// Pure money computation. No I/O. Currencies are NEVER added together.
const ACTIVE = new Set(['confirmed', 'checked_in']);        // counted as confirmed bookings
const HISTORY = new Set(['confirmed', 'checked_in', 'checked_out']); // used for average nightly rate
const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

export const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v));

export function dubaiToday(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dubai' }).format(now); // YYYY-MM-DD
}
const dayNum = (ymd) => Math.floor(Date.UTC(+ymd.slice(0, 4), +ymd.slice(5, 7) - 1, +ymd.slice(8, 10)) / 864e5);
const ymdOf = (n) => new Date(n * 864e5).toISOString().slice(0, 10);

export function buildMonths(today, ahead) {
  const out = [];
  let y = +today.slice(0, 4), m = +today.slice(5, 7);
  for (let i = 0; i <= ahead; i++) {
    const key = `${y}-${String(m).padStart(2, '0')}`;
    const start = dayNum(`${key}-01`);
    const ny = m === 12 ? y + 1 : y, nm = m === 12 ? 1 : m + 1;
    const end = dayNum(`${ny}-${String(nm).padStart(2, '0')}-01`); // exclusive
    out.push({ key, label: `${MON[m - 1]} ${y}`, short: MON[m - 1], start, end, days: end - start, current: i === 0 });
    y = ny; m = nm;
  }
  return out;
}

// Net money the booking produces before the company share:
// Airbnb payout if known, else gross minus channel fees, else owner+management amounts.
export function netOf(r) {
  const payout = num(r.airbnb_payout), gross = num(r.gross_amount), fees = num(r.channel_fees) ?? num(r.channel_amount) ?? 0;
  if (payout && payout > 0) return { net: payout, how: 'airbnb payout' };
  if (gross && gross > 0) return { net: gross - fees, how: fees ? 'gross - channel fees' : 'gross (no channel fee)' };
  const o = num(r.owner_amount), m = num(r.management_amount);
  if ((o || 0) + (m || 0) > 0) return { net: (o || 0) + (m || 0), how: 'owner + management amounts' };
  return { net: null, how: 'no amount entered' };
}

const nightsBetween = (ci, co) => Math.max(0, dayNum(co) - dayNum(ci));

export function compute({ properties, reservations, cheques, config, today, bankByCcy = {} }) {
  const months = buildMonths(today, config.monthsAhead);
  const winStart = months[0].start, winEnd = months[months.length - 1].end;
  const todayN = dayNum(today);
  const unitsCfg = config.unitsById || {};
  const unitOf = new Map();
  for (const p of properties) {
    const c = unitsCfg[String(p.id)];
    if (c && c.hidden) continue; // removed from the page entirely (bookings, forecast, rules); YallaPMS untouched
    unitOf.set(p.id, c
      ? { id: p.id, ...c, pmsName: p.name, pmsStatus: p.status, pmsCurrency: p.currency || null }
      : { id: p.id, label: p.name, currency: p.currency || 'AED', rule: 'excluded', share: 0, certainty: 'uncertain', note: 'New unit with no share rule. Excluded until configured.', pmsName: p.name, pmsStatus: p.status, pmsCurrency: p.currency || null });
  }
  const counted = (u) => u && (u.rule === 'lease' || u.rule === 'managed' || u.rule === 'zero');

  // ---- manual units (not in YallaPMS): config.manualUnits = [{ id, label, currency, rule, share, certainty, noForecast, bookings:[{guest, checkIn, checkOut, net}] }]
  // Their bookings are counted in the check-in month exactly like YallaPMS bookings. They never add forecast.
  const manualRes = [];
  // manual booking dedupe (12 Dec 2026): a manual booking with "dedupe": { propertyId, code, checkIn, checkOut } is dropped
  // automatically once YallaPMS has the same booking (same confirmation code, or same property + dates), so it is never counted twice.
  const pmsHas = (d) => reservations.some((r) => {
    if (d.code && String(r.external_id || '').toUpperCase().includes(String(d.code).toUpperCase())) return true;
    return d.propertyId != null && String(r.property_id) === String(d.propertyId) && r.check_in === d.checkIn && r.check_out === d.checkOut && r.status !== 'cancelled';
  });
  const droppedManual = [];
  for (const m of config.manualUnits || []) {
    const id = String(m.id);
    if (unitOf.has(id) || unitOf.has(Number(id))) throw new Error(`manual unit id ${id} clashes with a YallaPMS property id`);
    unitOf.set(id, { ...m, id, manual: true, bookings: undefined, pmsName: null, pmsStatus: 'manual', pmsCurrency: m.currency || null });
    (m.bookings || []).forEach((b, i) => { if (b.dedupe && pmsHas(b.dedupe)) { droppedManual.push({ unit: id, guest: b.guest }); return; } manualRes.push({
      id: `${id}#${i + 1}`, property_id: id, guest_name: b.guest, platform: 'manual', status: b.status || 'confirmed',
      check_in: b.checkIn, check_out: b.checkOut, airbnb_payout: b.net, company_override: b.company,
    }); });
  }
  reservations = reservations.concat(manualRes);
  // per-unit exclusions: unitsById[id].excludeReservations [reservationId] (e.g. an inquiry stored as a booking). Left untouched in YallaPMS.
  reservations = reservations.filter((r) => { const u = unitOf.get(r.property_id); return !(u && (u.excludeReservations || []).map(String).includes(String(r.id))); });
  // 13 Dec 2026 (Clifford 9:23 PM: 'remove green lawn hous from income'; confirmed: keep it listed at ZAR 0, no bookings):
  // unitsById[id].noBookings true = the unit stays listed, but none of its YallaPMS reservations count: no confirmed income,
  // no forecast, not in the bookings list. YallaPMS itself is untouched.
  reservations = reservations.filter((r) => { const u = unitOf.get(r.property_id); return !(u && u.noBookings); });

  // per-currency structure
  const ccys = {};
  const ensure = (c) => (ccys[c] ||= {
    currency: c,
    months: months.map((m) => ({ key: m.key, confirmedIn: 0, forecastIn: 0, rentOut: 0, noAmountBookings: 0, bookings: 0, confirmedUnsure: 0, forecastUnsure: 0, forecastPart: false })),
    units: {},
  });
  const unitRow = (u) => {
    const cc = ensure(u.currency);
    return (cc.units[u.id] ||= {
      id: u.id, label: u.label, rule: u.rule, share: u.share, certainty: u.certainty, note: u.note, unsure: !!u.unsure, unsureLabel: u.unsureLabel || (u.unsure ? 'UNSURE' : null), longTerm: !!u.longTerm, noBookings: !!u.noBookings,
      months: months.map((m) => ({ key: m.key, confirmedIn: 0, forecastIn: 0, bookedNightsWithAmount: 0, blockedNights: 0, noAmountBookings: 0 })),
      rate: null, rateNights: 0,
    });
  };
  for (const u of unitOf.values()) if (counted(u)) unitRow(u);

  const bookings = [];
  const unitRes = new Map();
  for (const r of reservations) {
    if (!unitOf.has(r.property_id)) continue;
    (unitRes.get(r.property_id) || unitRes.set(r.property_id, []).get(r.property_id)).push(r);
  }

  // ---- confirmed bookings, booked in check-in month
  for (const r of reservations) {
    const u = unitOf.get(r.property_id);
    if (!ACTIVE.has(r.status) || !u) continue;
    const ci = dayNum(r.check_in);
    if (ci < winStart || ci >= winEnd) continue;
    const mi = months.findIndex((m) => ci >= m.start && ci < m.end);
    const { net, how } = netOf(r);
    if (u.fromDate && r.check_in < u.fromDate) { bookings.push({ id: r.id, unitId: u.id, unit: u.label, currency: u.currency, guest: r.guest_name, checkIn: r.check_in, checkOut: r.check_out, month: months[mi].key, net: net === null ? null : round2(net), share: 0, company: null, counted: false, beforeFromDate: true }); continue; }
    const nights = nightsBetween(r.check_in, r.check_out);
    const entry = {
      id: r.id, unitId: u.id, unit: u.label, currency: u.currency, guest: r.guest_name, platform: r.platform, status: r.status,
      checkIn: r.check_in, checkOut: r.check_out, nights, month: months[mi].key,
      net: net === null ? null : round2(net), netHow: how, rule: u.rule, share: u.share,
      company: null, counted: counted(u),
    };
    if (counted(u)) {
      const row = unitRow(u), cm = ensure(u.currency).months[mi], um = row.months[mi];
      cm.bookings++;
      const ovRaw = r.company_override ?? (u.companyOverrides || {})[String(r.id)];
      const ov = ovRaw === undefined || ovRaw === null ? null : Number(ovRaw);
      if (ov !== null) { entry.company = round2(ov); entry.override = true; const on = (u.overrideNotes || {})[String(r.id)]; if (on) { entry.flag = on.flag || null; if (on.guest) entry.guest = on.guest; } cm.confirmedIn += ov; um.confirmedIn += ov; if (u.unsure) cm.confirmedUnsure += ov; }
      else if (net === null) { if (u.rule !== 'zero') { cm.noAmountBookings++; um.noAmountBookings++; } }
      else { entry.company = round2(net * u.share); cm.confirmedIn += net * u.share; um.confirmedIn += net * u.share; if (u.unsure) cm.confirmedUnsure += net * u.share; }
    }
    bookings.push(entry);
  }

  // ---- nights booked (with an amount) and blocked, allocated to the month they fall in; avg nightly net rate
  for (const u of unitOf.values()) {
    if (!counted(u)) continue;
    const row = unitRow(u);
    let rateNet = 0, rateNights = 0;
    for (const r of unitRes.get(u.id) || []) {
      const ci = dayNum(r.check_in), co = dayNum(r.check_out);
      const { net } = netOf(r);
      if (r.status === 'blocked') {
        months.forEach((m, i) => { row.months[i].blockedNights += Math.max(0, Math.min(co, m.end) - Math.max(ci, m.start)); });
        continue;
      }
      const hasOv = r.company_override != null || (u.companyOverrides || {})[String(r.id)] != null;
      if (ACTIVE.has(r.status) && net === null && hasOv && co > ci) { months.forEach((m, i) => { row.months[i].bookedNightsWithAmount += Math.max(0, Math.min(co, m.end) - Math.max(ci, m.start)); }); continue; }
      if (!ACTIVE.has(r.status) || net === null || co <= ci) {
        if (HISTORY.has(r.status) && net !== null && co > ci && ci >= todayN - config.rateLookbackDays && !(u.fromDate && r.check_in < u.fromDate)) { rateNet += net; rateNights += co - ci; }
        continue;
      }
      months.forEach((m, i) => { row.months[i].bookedNightsWithAmount += Math.max(0, Math.min(co, m.end) - Math.max(ci, m.start)); });
      if (ci >= todayN - config.rateLookbackDays && !(u.fromDate && r.check_in < u.fromDate)) { rateNet += net; rateNights += co - ci; }
    }
    if (rateNights > 0) { row.rate = round2(rateNet / rateNights); row.rateNights = rateNights; }
    // forecast extra to reach target occupancy
    months.forEach((m, i) => {
      const um = row.months[i];
      if (row.rate === null || u.noForecast || (u.noForecastMonths || []).includes(m.key)) return;
      // only future part of the current month is forecastable
      const from = Math.max(m.start, todayN), avail = Math.max(0, m.end - from - Math.min(um.blockedNights, m.end - from));
      const target = config.targetOccupancy * (m.end - m.start - um.blockedNights);
      const already = um.bookedNightsWithAmount;
      let extra = Math.max(0, Math.min(target - already, avail));
      um.forecastNights = round2(extra);
      um.forecastIn = extra * row.rate * u.share;
      const cm2 = ensure(u.currency).months[i]; cm2.forecastIn += um.forecastIn;
      if (extra > 0) { cm2.forecastPart = true; if (u.unsure) cm2.forecastUnsure += 1; }
    });
  }

  // ---- rent cheques going out (AED etc: currency of lease schedule)
  const rent = [];
  for (const c of cheques) {
    const due = c.due_date, dn = dayNum(due), amt = num(c.amount);
    const u = unitOf.get(c.property_id);
    const item = { id: c.id, unitId: c.property_id, unit: u ? u.label : String(c.property_id), currency: c.currency || 'AED', due, amount: round2(amt), seq: c.seq, landlord: c.landlord, paidOn: c.paid_on || null };
    if (c.paid_on) { item.state = 'paid'; }
    else if (dn < todayN && (config.rentCountInMonth || {})[String(c.id)]) {
      // overdue, not yet cleared cheque that is counted in a chosen month (config.rentCountInMonth {chequeId: "YYYY-MM"}); YallaPMS unchanged
      const mk = config.rentCountInMonth[String(c.id)]; const mi = months.findIndex((m) => m.key === mk);
      item.state = 'overdue-counted'; item.countedIn = mk; item.inWindow = mi >= 0; if (mi >= 0) ensure(item.currency).months[mi].rentOut += amt;
    }
    else if (dn < todayN) { item.state = 'issued-not-marked-paid'; }
    else { item.state = 'upcoming'; const mi = months.findIndex((m) => dn >= m.start && dn < m.end); item.inWindow = mi >= 0; if (mi >= 0) ensure(item.currency).months[mi].rentOut += amt; }
    rent.push(item);
  }

  // ---- totals and rounding
  const out = { today, months: months.map(({ key, label, short, days, current }) => ({ key, label, short, days, current })), currencies: {}, bookings, rent: rent.filter((r) => r.state !== 'paid').sort((a, b) => a.due.localeCompare(b.due)) };
  for (const [c, cc] of Object.entries(ccys)) {
    const tot = { confirmedIn: 0, forecastIn: 0, rentOut: 0, noAmountBookings: 0 };
    const T = { confirmedUnsure: 0, forecastUnsure: 0 };
    for (const m of cc.months) {
      m.confirmedIn = round2(m.confirmedIn); m.forecastIn = round2(m.forecastIn); m.rentOut = round2(m.rentOut);
      tot.confirmedIn += m.confirmedIn; tot.forecastIn += m.forecastIn;
      T.confirmedUnsure += m.confirmedUnsure; T.forecastUnsure += m.forecastPart ? m.forecastUnsure : 0; m.confirmedUnsure = round2(m.confirmedUnsure); tot.rentOut += m.rentOut; tot.noAmountBookings += m.noAmountBookings;
    }
    for (const row of Object.values(cc.units)) for (const um of row.months) { um.confirmedIn = round2(um.confirmedIn); um.forecastIn = round2(um.forecastIn); }
    const bank = bankByCcy[c] || null;
    out.currencies[c] = {
      currency: c, months: cc.months, units: Object.values(cc.units),
      totals: { confirmedUnsure: round2(T.confirmedUnsure), forecastUnsure: T.forecastUnsure, confirmedIn: round2(tot.confirmedIn), forecastIn: round2(tot.forecastIn), rentOut: round2(tot.rentOut), noAmountBookings: tot.noAmountBookings, confirmedNet: round2(tot.confirmedIn - tot.rentOut) },
      bank,
    };
  }
  // currencies with a bank figure but no activity still show
  for (const [c, b] of Object.entries(bankByCcy)) if (!out.currencies[c]) out.currencies[c] = { currency: c, months: months.map((m) => ({ key: m.key, confirmedIn: 0, forecastIn: 0, rentOut: 0, noAmountBookings: 0, bookings: 0 })), units: [], totals: { confirmedIn: 0, forecastIn: 0, rentOut: 0, noAmountBookings: 0, confirmedNet: 0, confirmedUnsure: 0, forecastUnsure: 0 }, bank: b };
  // ---- owner's draw below the line (e.g. Clifford's salary). Never added to operating costs (rentOut) or operating totals.
  // config.ownerDraw = { currency, label, schedule: {"YYYY-MM": amount}, repayments: {"YYYY-MM": {amount, note}} }
  const od = config.ownerDraw;
  if (od && od.currency) {
    const cur = out.currencies[od.currency];
    if (cur) {
      const T = { draw: 0, repayment: 0, netDraw: 0, leftConfirmed: 0, leftForecast: 0 };
      for (const m of cur.months) {
        const draw = round2(num(od.schedule?.[m.key]) ?? 0);
        const rep = round2(num(od.repayments?.[m.key]?.amount) ?? 0);
        m.draw = draw; m.drawRepayment = rep; m.netDraw = round2(draw - rep);
        m.operatingConfirmed = round2(m.confirmedIn - m.rentOut);
        m.operatingForecast = round2(m.confirmedIn + m.forecastIn - m.rentOut);
        m.leftConfirmed = round2(m.operatingConfirmed - m.netDraw);
        m.leftForecast = round2(m.operatingForecast - m.netDraw);
        T.draw += draw; T.repayment += rep; T.netDraw += m.netDraw; T.leftConfirmed += m.leftConfirmed; T.leftForecast += m.leftForecast;
      }
      cur.draw = { label: od.label || "Owner's draw", currency: od.currency, repayments: od.repayments || {},
        totals: Object.fromEntries(Object.entries(T).map(([k, v]) => [k, round2(v)])) };
    }
  }
  out.unitRules = [...unitOf.values()].map((u) => ({ id: u.id, pmsName: u.pmsName, pmsStatus: u.pmsStatus, label: u.label, owner: u.owner, currency: u.currency, rule: u.rule, share: u.share, certainty: u.certainty, note: u.note, unsure: !!u.unsure, unsureLabel: u.unsureLabel || null, longTerm: !!u.longTerm, fromDate: u.fromDate || null, rate: ccys[u.currency]?.units[u.id]?.rate ?? null, rateNights: ccys[u.currency]?.units[u.id]?.rateNights ?? 0 }));
  return out;
}
