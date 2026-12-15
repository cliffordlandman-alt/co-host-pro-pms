// The Co-Host Business Command Centre (preview, 15 Dec 2026).
// Additive module for the money app: Business Progress (departments, projects, weighted milestones, tasks, targets,
// AI agents, timeline), the executive finance overview and a rule-based business manager.
// Rules: never invent numbers. Progress comes only from recorded milestones/tasks; unknown values are null and the UI
// shows "Not Set" / "Data Unavailable". Finance figures come only from the existing compute() summary (unchanged logic).
import crypto from 'node:crypto';

export const STATUSES = ['Not Started', 'In Progress', 'Awaiting Approval', 'Waiting for Third Party', 'Blocked', 'Overdue', 'Completed', 'On Hold'];
export const PRIORITIES = ['Low', 'Medium', 'High', 'Critical'];
export const PERIODS = ['weekly', 'monthly', 'quarterly', 'annual'];
export const DEPARTMENTS = ['Company Registration', 'DET / DTCM Licensing', 'Finance', 'Property Onboarding', 'Reservations & Revenue', 'Sales & Owner Acquisition', 'Marketing', 'Website Development', 'PMS Development', 'Furnishing Projects', 'Legal & Compliance', 'HR & Employee Visas', 'Property Operations'];
// metrics the system already knows (auto-filled). Anything else is "manual" and entered by the owner.
export const METRICS = {
  active_properties: { label: 'Active properties', unit: 'count' },
  company_revenue_month_AED: { label: 'Company revenue this month (AED, confirmed)', unit: 'AED' },
  company_revenue_month_ZAR: { label: 'Company revenue this month (ZAR, confirmed)', unit: 'ZAR' },
  net_profit_month_AED: { label: 'Net company profit this month (AED, confirmed in minus rent)', unit: 'AED' },
  operating_expenses_month_AED: { label: 'Operating expenses this month (AED rent cheques)', unit: 'AED' },
  cash_reserves_AED: { label: 'Cash reserves (AED bank balance)', unit: 'AED' },
  gross_booking_revenue_month_AED: { label: 'Gross booking revenue this month (AED)', unit: 'AED' },
  occupancy_month_AED: { label: 'Occupancy this month (AED units, %)', unit: '%' },
  adr_month_AED: { label: 'ADR this month (AED, net per night)', unit: 'AED' },
  revpar_month_AED: { label: 'RevPAR this month (AED)', unit: 'AED' },
  completed_milestones: { label: 'Completed milestones (all projects)', unit: 'count' },
  manual: { label: 'Manual value (no data source yet)', unit: '' },
};
// manual-entry variants that the money page merges into the real property (same list as the hub)
const MERGE_INTO = { 'manual-sunrisebay2106': '5', 'manual-noor802': '47', 'manual-jvt-kariem-2nd': '11', 'manual-garden-lihle': '4' };

const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const now = () => new Date().toISOString();
const dayNum = (ymd) => Math.floor(Date.parse(ymd + 'T00:00:00Z') / 864e5);
const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

// ---------------- schema (idempotent migrations; never touches the existing tables)
export function migrate(db) {
  db.exec(`
CREATE TABLE IF NOT EXISTS cc_meta (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS cc_departments (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, responsible TEXT, budget REAL, budget_ccy TEXT DEFAULT 'AED', notes TEXT, custom INTEGER DEFAULT 0, sort INTEGER DEFAULT 0, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS cc_projects (id INTEGER PRIMARY KEY AUTOINCREMENT, dept_id INTEGER REFERENCES cc_departments(id), name TEXT NOT NULL, description TEXT, assignee TEXT, priority TEXT DEFAULT 'Medium', status TEXT NOT NULL DEFAULT 'Not Started', start_date TEXT, deadline TEXT, budget REAL, budget_ccy TEXT DEFAULT 'AED', actual_spend REAL, dependencies TEXT, notes TEXT, documents TEXT, blockers TEXT, next_action TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS cc_milestones (id INTEGER PRIMARY KEY AUTOINCREMENT, project_id INTEGER NOT NULL REFERENCES cc_projects(id) ON DELETE CASCADE, title TEXT NOT NULL, weight REAL NOT NULL DEFAULT 1, done INTEGER NOT NULL DEFAULT 0, done_at TEXT, due_date TEXT, evidence TEXT, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS cc_tasks (id INTEGER PRIMARY KEY AUTOINCREMENT, project_id INTEGER REFERENCES cc_projects(id) ON DELETE CASCADE, parent_id INTEGER REFERENCES cc_tasks(id) ON DELETE CASCADE, title TEXT NOT NULL, assignee TEXT, status TEXT NOT NULL DEFAULT 'Open', due_date TEXT, done_at TEXT, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS cc_targets (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, metric TEXT NOT NULL, period TEXT NOT NULL, direction TEXT NOT NULL DEFAULT 'increase', start_value REAL, target_value REAL NOT NULL, manual_current REAL, start_date TEXT NOT NULL, deadline TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS cc_agents (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, kind TEXT DEFAULT 'AI agent', project_id INTEGER REFERENCES cc_projects(id), current_task TEXT, last_activity_at TEXT, last_activity TEXT, deliverables TEXT, outstanding TEXT, errors TEXT, blockers TEXT, repo TEXT, commits TEXT, pull_requests TEXT, test_status TEXT, preview_url TEXT, deploy_status TEXT, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS cc_agent_tokens (id INTEGER PRIMARY KEY AUTOINCREMENT, agent_id INTEGER NOT NULL REFERENCES cc_agents(id) ON DELETE CASCADE, sha256 TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL, revoked INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS cc_activity (id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT NOT NULL, user TEXT NOT NULL, dept_id INTEGER, project_id INTEGER, entity TEXT NOT NULL, entity_id INTEGER, action TEXT NOT NULL, detail TEXT, event_date TEXT);
`);
  // 15 Dec 2026: optional hand-set percentage (slider). NULL = use the counted steps/tasks.
  for (const t of ['cc_projects', 'cc_tasks']) { const cols = db.prepare('PRAGMA table_info(' + t + ')').all().map((c) => c.name); if (!cols.includes('manual_pct')) db.exec('ALTER TABLE ' + t + ' ADD COLUMN manual_pct REAL'); }
  { const cols = db.prepare('PRAGMA table_info(cc_tasks)').all().map((c) => c.name); if (!cols.includes('my_work')) db.exec('ALTER TABLE cc_tasks ADD COLUMN my_work INTEGER NOT NULL DEFAULT 0'); }
  const v = db.prepare("SELECT value FROM cc_meta WHERE key='schema'").get();
  if (!v) db.prepare("INSERT INTO cc_meta (key,value) VALUES ('schema','1')").run();
}

// Seed only real, known items (once). Status marked honestly; everything else left empty for Clifford.
export function seed(db) {
  if (db.prepare("SELECT value FROM cc_meta WHERE key='seeded'").get()) return false;
  const t = now();
  DEPARTMENTS.forEach((n, i) => db.prepare('INSERT OR IGNORE INTO cc_departments (name,sort,created_at) VALUES (?,?,?)').run(n, i, t));
  const dep = (n) => db.prepare('SELECT id FROM cc_departments WHERE name=?').get(n).id;
  const proj = (p) => Number(db.prepare('INSERT INTO cc_projects (dept_id,name,description,status,deadline,blockers,next_action,notes,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)')
    .run(dep(p.dept), p.name, p.description, p.status, p.deadline || null, p.blockers || null, p.next_action || null, p.notes || null, t, t).lastInsertRowid);
  const ms = (pid, title, done, doneAt, evidence) => db.prepare('INSERT INTO cc_milestones (project_id,title,weight,done,done_at,evidence,created_at) VALUES (?,?,?,?,?,?,?)').run(pid, title, 1, done ? 1 : 0, doneAt || null, evidence || null, t);
  const act = (pid, deptName, action, detail, date) => db.prepare('INSERT INTO cc_activity (ts,user,dept_id,project_id,entity,entity_id,action,detail,event_date) VALUES (?,?,?,?,?,?,?,?,?)').run(t, 'system', dep(deptName), pid, 'project', pid, action, detail, date);

  const reg = proj({ dept: 'Company Registration', name: 'Complete company registration (The Co-Host For Vacation Homes Rental)', status: 'In Progress', deadline: '2027-06-10',
    description: 'DED initial approval 1851861 (valid to 10 Jun 2027). No full trade licence yet.', next_action: 'Not Set', notes: 'Deadline = expiry of the DED initial approval. Milestone list is incomplete: add the remaining registration steps.' });
  ms(reg, 'DED initial approval 1851861 received', true, null, 'DED initial approval 1851861, valid to 10 Jun 2027');
  ms(reg, 'Office Ejari registered (F11, Commercial-03, Saih Shuaib 2, Dubai Industrial City)', true, '2026-12-14', 'Ejari contract 0120261214006852, 14 Dec 2026');
  ms(reg, 'Full trade licence issued', false, null, null);
  act(reg, 'Company Registration', 'milestone completed', 'Office Ejari registered (contract 0120261214006852)', '2026-12-14');

  const web = proj({ dept: 'Website Development', name: 'co-host.pro website redesign', status: 'Awaiting Approval',
    description: 'Redesigned site with property pop-up, services, furnishing configurator. Preview only; live site unchanged.', blockers: 'Live domain still points to Replit; DNS switch question unanswered (KILS-18).', next_action: 'Clifford reviews the preview and answers the open business questions.',
    notes: 'Preview: https://cohost-preview.145-241-118-107.sslip.io' });
  ms(web, 'Preview built and tested', true, '2026-12-14', 'https://cohost-preview.145-241-118-107.sslip.io');
  ms(web, 'Clifford approves the preview', false, null, null);
  ms(web, 'co-host.pro DNS moved off Replit and site published', false, null, null);

  proj({ dept: 'PMS Development', name: 'YallaPMS / PMS development', status: 'In Progress', description: 'YallaPMS property management system (live at https://145-241-118-107.sslip.io/). Repo: cliffordlandman-alt/co-host-pro-pms.',
    notes: 'No milestones recorded yet, so progress is Not Set.' });

  const meta = proj({ dept: 'Marketing', name: 'Meta business portfolio "The Co Host"', status: 'Waiting for Third Party',
    description: 'Meta business portfolio created 10 Dec 2026 (business_id 1173831765364674), contact hello@co-host.pro.', blockers: 'Business verification needs the full trade licence.', next_action: 'Verify the portfolio once the trade licence is issued.' });
  ms(meta, 'Business portfolio created', true, '2026-12-10', 'business_id 1173831765364674');
  ms(meta, 'Business verified with Meta', false, null, null);
  db.prepare('UPDATE cc_projects SET dependencies=? WHERE id=?').run('Needs: ' + 'Complete company registration (full trade licence)', meta);
  act(meta, 'Marketing', 'milestone completed', 'Meta business portfolio created', '2026-12-10');
  db.prepare("INSERT INTO cc_meta (key,value) VALUES ('seeded',?)").run(t);
  return true;
}

// ---------------- helpers
function log(db, user, o) {
  db.prepare('INSERT INTO cc_activity (ts,user,dept_id,project_id,entity,entity_id,action,detail,event_date) VALUES (?,?,?,?,?,?,?,?,?)')
    .run(now(), user, o.dept_id ?? null, o.project_id ?? null, o.entity, o.entity_id ?? null, o.action, String(o.detail ?? '').slice(0, 500), o.event_date || null);
}
class Bad extends Error {}
const str = (v, max = 500, req = false) => { if (v === undefined || v === null || v === '') { if (req) throw new Bad('required field missing'); return null; } const s = String(v).trim(); if (req && !s) throw new Bad('required field missing'); if (s.length > max) throw new Bad('text too long'); return s || null; };
const numOrNull = (v) => { if (v === undefined || v === null || v === '') return null; const n = Number(v); if (!Number.isFinite(n) || Math.abs(n) > 1e12) throw new Bad('invalid number'); return n; };
const dateOrNull = (v, name) => { if (v === undefined || v === null || v === '') return null; if (!isDate(v)) throw new Bad(name + ' must be YYYY-MM-DD'); return v; };
const oneOf = (v, list, name, def) => { if (v === undefined || v === null || v === '') return def; if (!list.includes(v)) throw new Bad(name + ' must be one of: ' + list.join(', ')); return v; };

export function projectProgress(milestones) {
  const total = milestones.reduce((a, m) => a + (m.weight > 0 ? m.weight : 0), 0);
  if (!total) return null; // no milestones: Not Set
  const done = milestones.reduce((a, m) => a + (m.done && m.weight > 0 ? m.weight : 0), 0);
  return Math.round((done / total) * 1000) / 10;
}
export function effectiveStatus(p, today) {
  if (p.status !== 'Completed' && p.status !== 'On Hold' && p.deadline && p.deadline < today) return 'Overdue';
  return p.status;
}

// ---------------- metrics from the existing money summary (no new calculations of company income)
export function metricsFromSummary(S, db) {
  const out = {};
  if (S) {
    const seen = new Set();
    for (const c of Object.values(S.currencies || {})) for (const u of c.units || []) if (u.rule === 'lease' || u.rule === 'managed') seen.add(MERGE_INTO[String(u.id)] || String(u.id));
    out.active_properties = seen.size;
    for (const ccy of ['AED', 'ZAR']) {
      const cur = S.currencies?.[ccy]; if (!cur) continue;
      const m0 = cur.months[0];
      out['company_revenue_month_' + ccy] = m0.confirmedIn;
      if (ccy === 'AED') {
        out.operating_expenses_month_AED = m0.rentOut;
        out.net_profit_month_AED = r2(m0.confirmedIn - m0.rentOut);
        if (cur.bank) out.cash_reserves_AED = cur.bank.amount;
        const mk = S.months[0].key;
        const bk = (S.bookings || []).filter((b) => b.counted && b.currency === 'AED' && b.month === mk && b.net != null);
        out.gross_booking_revenue_month_AED = r2(bk.reduce((a, b) => a + b.net, 0));
        const nights = bk.reduce((a, b) => a + (b.nights || 0), 0);
        if (nights) out.adr_month_AED = r2(out.gross_booking_revenue_month_AED / nights);
        let booked = 0, avail = 0;
        for (const u of cur.units) { if (u.rule === 'zero' || u.noBookings) continue; const um = u.months[0]; booked += um.bookedNightsWithAmount; avail += S.months[0].days - um.blockedNights; }
        if (avail > 0) { out.occupancy_month_AED = r2((booked / avail) * 100); out.revpar_month_AED = r2(out.gross_booking_revenue_month_AED / avail); }
      }
    }
  }
  out.completed_milestones = db.prepare('SELECT count(*) n FROM cc_milestones WHERE done=1').get().n;
  return out;
}

export function evalTarget(t, metrics, today) {
  const auto = t.metric !== 'manual';
  const current = auto ? (metrics[t.metric] ?? null) : t.manual_current;
  const start = t.start_value;
  const res = { ...t, current, auto, pct: null, gap: null, requiredPerDay: null, forecast: null, state: 'Data Unavailable' };
  if (current === null || current === undefined) return res;
  const up = t.direction !== 'decrease';
  res.gap = r2(up ? Math.max(0, t.target_value - current) : Math.max(0, current - t.target_value));
  if (start !== null && start !== undefined && start !== t.target_value) res.pct = Math.max(0, Math.round(((current - start) / (t.target_value - start)) * 1000) / 10);
  else if (up && t.target_value > 0) res.pct = Math.round((current / t.target_value) * 1000) / 10;
  const total = dayNum(t.deadline) - dayNum(t.start_date), elapsed = dayNum(today) - dayNum(t.start_date), left = dayNum(t.deadline) - dayNum(today);
  if (left > 0 && res.gap > 0) res.requiredPerDay = r2(res.gap / left);
  // forecast only with a starting position and at least 7 days of history
  if (start !== null && start !== undefined && elapsed >= 7 && left >= 0) res.forecast = r2(current + ((current - start) / elapsed) * left);
  const reached = up ? current >= t.target_value : current <= t.target_value;
  if (reached) res.state = 'Achieved';
  else if (left < 0) res.state = 'Behind schedule';
  else if (res.pct !== null && total > 0 && elapsed >= 0) { const exp = (elapsed / total) * 100; res.state = res.pct >= exp ? 'On track' : res.pct >= exp - 15 ? 'At risk' : 'Behind schedule'; }
  else res.state = 'Not enough data';
  return res;
}

// ---------------- executive finance overview (per currency, never mixed)
export function financeOverview(S, targets, today) {
  if (!S) return null;
  const mk = S.months[0].key, monthEnd = S.months[1] ? S.months[1].key + '-01' : null;
  const out = { month: S.months[0].label, today, currencies: {} };
  for (const [ccy, cur] of Object.entries(S.currencies || {})) {
    const m0 = cur.months[0];
    const bk = (S.bookings || []).filter((b) => b.counted && b.currency === ccy);
    const bm = bk.filter((b) => b.month === mk);
    const gross = r2(bm.filter((b) => b.net != null).reduce((a, b) => a + b.net, 0));
    const ownerShare = r2(bm.filter((b) => b.net != null && b.company != null).reduce((a, b) => a + (b.net - b.company), 0));
    const companyFromGross = r2(bm.filter((b) => b.net != null && b.company != null).reduce((a, b) => a + b.company, 0));
    const rentAll = (S.rent || []).filter((r) => r.currency === ccy);
    const in30 = rentAll.filter((r) => r.state === 'upcoming' && dayNum(r.due) - dayNum(today) <= 30);
    const notMarked = rentAll.filter((r) => r.state === 'issued-not-marked-paid');
    const expected = r2(bk.filter((b) => b.checkIn >= today && b.company != null).reduce((a, b) => a + b.company, 0));
    const tgt = targets.find((t) => t.metric === 'company_revenue_month_' + ccy && t.period === 'monthly' && t.start_date <= today && t.deadline >= today);
    const bank = cur.bank;
    let monthEndCash = null, monthEndNote;
    if (!bank) monthEndNote = 'Data Unavailable: no bank balance recorded.';
    else if (bank.asOf.slice(0, 7) !== mk) monthEndNote = 'Data Unavailable: the bank balance is from ' + bank.asOf + ', not this month. Update it to get a month-end forecast.';
    else {
      const inAfter = bm.filter((b) => b.checkIn > bank.asOf && b.company != null).reduce((a, b) => a + b.company, 0);
      const rentAfter = rentAll.filter((r) => r.state === 'upcoming' && r.due > bank.asOf && (!monthEnd || r.due < monthEnd)).reduce((a, r) => a + r.amount, 0);
      const draw = m0.draw || 0;
      monthEndCash = r2(bank.amount + inAfter + m0.forecastIn - rentAfter - draw);
      monthEndNote = 'Forecast: bank ' + bank.asOf + ' + confirmed company income checking in after that date + occupancy forecast − rent cheques due before month end' + (draw ? ' − salary for the month' : '') + '.';
    }
    out.currencies[ccy] = {
      currency: ccy,
      availableCash: bank ? { amount: bank.amount, asOf: bank.asOf, stale: dayNum(today) - dayNum(bank.asOf) > 35, estimate: /^\s*est\.?\b/i.test(bank.note || ''), note: bank.note || null } : null,
      grossBookingRevenueMonth: gross,
      companyRevenueMonth: m0.confirmedIn,
      ownerShareMonth: ownerShare,
      companyFromGrossMonth: companyFromGross, companyFixedMonth: r2(m0.confirmedIn - companyFromGross),
      companyExpensesMonth: m0.rentOut,
      expensesNote: 'Only rent cheques from YallaPMS lease schedules are tracked as company expenses. Other costs are not recorded in this system yet.',
      ownerDrawMonth: m0.draw ?? null,
      netProfitMonth: r2(m0.confirmedIn - m0.rentOut),
      forecastExtraMonth: m0.forecastIn,
      expectedIncoming: expected,
      expectedForecastWindow: cur.totals.forecastIn,
      outstanding: { chequesNotMarkedPaid: notMarked.length, chequesNotMarkedPaidAmount: r2(notMarked.reduce((a, r) => a + r.amount, 0)), bookingsWithoutAmount: cur.totals.noAmountBookings },
      upcoming30: { count: in30.length, amount: r2(in30.reduce((a, r) => a + r.amount, 0)), items: in30.map((r) => ({ unit: r.unit, due: r.due, amount: r.amount })) },
      revenueTarget: tgt ? { id: tgt.id, target: tgt.target_value, pct: tgt.target_value > 0 ? Math.round((m0.confirmedIn / tgt.target_value) * 1000) / 10 : null } : null,
      monthEndCash, monthEndNote,
    };
  }
  return out;
}

// owner statements: per managed property, per month, from the bookings compute() already produced
export function ownerStatements(S) {
  if (!S) return [];
  const rules = new Map((S.unitRules || []).map((u) => [String(u.id), u]));
  const map = new Map();
  for (const b of S.bookings || []) {
    if (!b.counted || b.rule !== 'managed') continue;
    const id = MERGE_INTO[String(b.unitId)] || String(b.unitId);
    const u = rules.get(id) || rules.get(String(b.unitId)) || {};
    const k = id;
    if (!map.has(k)) map.set(k, { id, label: String(u.label || b.unit).replace(/\s\(manual[^)]*\)/g, ''), owner: u.owner || null, currency: b.currency, share: u.share ?? b.share, months: {}, missing: 0 });
    const o = map.get(k);
    const m = (o.months[b.month] ||= { gross: 0, company: 0, owner: 0, bookings: 0 });
    m.bookings++;
    if (b.net == null || b.company == null) { o.missing++; continue; }
    m.gross = r2(m.gross + b.net); m.company = r2(m.company + b.company); m.owner = r2(m.owner + b.net - b.company);
  }
  return [...map.values()].sort((a, b) => a.currency.localeCompare(b.currency) || a.label.localeCompare(b.label));
}

// ---------------- the board (everything Business Progress shows)
export function board(db, S, today) {
  const depts = db.prepare('SELECT * FROM cc_departments ORDER BY sort, id').all();
  const projects = db.prepare('SELECT * FROM cc_projects ORDER BY id').all();
  const ms = db.prepare('SELECT * FROM cc_milestones ORDER BY project_id, id').all();
  const tasks = db.prepare('SELECT * FROM cc_tasks ORDER BY id').all();
  const metrics = metricsFromSummary(S, db);
  const targets = db.prepare('SELECT * FROM cc_targets ORDER BY deadline, id').all().map((t) => evalTarget(t, metrics, today));
  const P = projects.map((p) => {
    const m = ms.filter((x) => x.project_id === p.id), tk = tasks.filter((x) => x.project_id === p.id && !x.my_work);
    return { ...p, statusEffective: effectiveStatus(p, today), progress: projectProgress(m), milestones: m, tasks: tk,
      weightTotal: m.reduce((a, x) => a + x.weight, 0), weightDone: m.filter((x) => x.done).reduce((a, x) => a + x.weight, 0),
      openTasks: tk.filter((x) => x.status !== 'Done').length, overdueTasks: tk.filter((x) => x.status !== 'Done' && x.due_date && x.due_date < today).length };
  });
  const D = depts.map((d) => {
    const ps = P.filter((p) => p.dept_id === d.id);
    const wt = ps.reduce((a, p) => a + p.weightTotal, 0), wd = ps.reduce((a, p) => a + p.weightDone, 0);
    const budgets = ps.filter((p) => p.budget != null), spends = ps.filter((p) => p.actual_spend != null);
    const nextDeadline = ps.filter((p) => p.deadline && p.statusEffective !== 'Completed').map((p) => p.deadline).sort()[0] || null;
    return { ...d, projects: ps.map((p) => p.id), progress: wt ? Math.round((wd / wt) * 1000) / 10 : null,
      activeProjects: ps.filter((p) => !['Completed', 'On Hold', 'Not Started'].includes(p.statusEffective)).length,
      completedMilestones: ms.filter((x) => x.done && ps.some((p) => p.id === x.project_id)).length,
      outstandingMilestones: ms.filter((x) => !x.done && ps.some((p) => p.id === x.project_id)).map((x) => x.title),
      priorities: ps.filter((p) => p.next_action && p.next_action !== 'Not Set' && p.statusEffective !== 'Completed').map((p) => p.next_action),
      blockers: ps.filter((p) => p.blockers).map((p) => ({ project: p.name, text: p.blockers })),
      dependencies: ps.filter((p) => p.dependencies).map((p) => ({ project: p.name, text: p.dependencies })),
      budget: d.budget ?? (budgets.length ? r2(budgets.reduce((a, p) => a + p.budget, 0)) : null),
      actual: spends.length ? r2(spends.reduce((a, p) => a + p.actual_spend, 0)) : null,
      nextDeadline,
      responsible: d.responsible || [...new Set(ps.map((p) => p.assignee).filter(Boolean))].join(', ') || null,
      nextAction: nextActionForDept(ps) };
  });
  const allW = P.filter((p) => p.status !== 'On Hold');
  const wt = allW.reduce((a, p) => a + p.weightTotal, 0), wd = allW.reduce((a, p) => a + p.weightDone, 0);
  const monthly = targets.filter((t) => t.period === 'monthly' && t.pct !== null);
  const pickT = (metric) => targets.find((t) => t.metric === metric || (metric === 'company_revenue' && t.metric.startsWith('company_revenue_month')) ) || null;
  const exec = {
    overallCompletion: wt ? Math.round((wd / wt) * 1000) / 10 : null,
    overallBasis: wt ? wd + ' of ' + wt + ' milestone weight completed across ' + allW.filter((p) => p.weightTotal).length + ' projects with milestones' : null,
    monthlyTargetAchievement: monthly.length ? Math.round((monthly.reduce((a, t) => a + Math.min(100, t.pct), 0) / monthly.length) * 10) / 10 : null,
    activeProjects: P.filter((p) => !['Completed', 'On Hold', 'Not Started'].includes(p.statusEffective)).length,
    completedMilestones: ms.filter((x) => x.done).length, totalMilestones: ms.length,
    outstandingTasks: tasks.filter((x) => x.status !== 'Done').length,
    overdueTasks: tasks.filter((x) => x.status !== 'Done' && x.due_date && x.due_date < today).length,
    blockedProjects: P.filter((p) => p.statusEffective === 'Blocked').length,
    activeProperties: metrics.active_properties ?? null,
    propertyTarget: pickT('active_properties'), revenueTarget: pickT('company_revenue'), profitTarget: pickT('net_profit_month_AED'), cashTarget: pickT('cash_reserves_AED'),
  };
  const agents = db.prepare('SELECT * FROM cc_agents ORDER BY name').all().map((a) => {
    const mine = tasks.filter((t) => t.assignee && t.assignee.toLowerCase() === a.name.toLowerCase());
    const recent = a.last_activity_at && Date.now() - Date.parse(a.last_activity_at) < 24 * 3600e3;
    return { ...a, completion: mine.length ? Math.round((mine.filter((t) => t.status === 'Done').length / mine.length) * 1000) / 10 : null, taskCount: mine.length,
      activity: recent ? 'Active (confirmed update in the last 24 hours)' : a.last_activity_at ? 'No confirmed activity in the last 24 hours' : 'No confirmed activity yet' };
  });
  return { today, tasks, departments: D, projects: P, targets, metrics, exec, agents, statuses: STATUSES, priorities: PRIORITIES, periods: PERIODS, metricDefs: METRICS };
}
function nextActionForDept(ps) {
  const open = ps.filter((p) => p.statusEffective !== 'Completed');
  if (!ps.length) return 'Not Set: no projects in this department yet.';
  const b = open.find((p) => p.statusEffective === 'Blocked' || p.blockers); if (b) return 'Resolve blocker on "' + b.name + '": ' + (b.blockers || 'status is Blocked');
  const n = open.find((p) => p.next_action && p.next_action !== 'Not Set'); if (n) return n.next_action;
  const m = open.find((p) => !p.milestones.length); if (m) return 'Add milestones to "' + m.name + '" so progress can be measured.';
  return open.length ? 'Not Set' : 'All projects completed.';
}

// ---------------- today's attention (rule-based, links to the exact place)
export function attention(B, S, F, today) {
  const items = [];
  const add = (urgency, type, title, detail, href) => items.push({ urgency, type, title, detail, href });
  const days = (d) => dayNum(d) - dayNum(today);
  if (S) {
    for (const r of S.rent || []) {
      if (r.state === 'upcoming' && days(r.due) <= 14) add(days(r.due) <= 3 ? 'high' : 'medium', 'Upcoming payment', 'Rent cheque ' + r.currency + ' ' + r.amount.toLocaleString('en-US') + ' · ' + r.unit, 'Due ' + r.due + (days(r.due) === 0 ? ' (today)' : ' (in ' + days(r.due) + ' days)'), '#finances/expenses');
      if (r.state === 'issued-not-marked-paid') add('medium', 'Outstanding approval', 'Cheque not marked paid · ' + r.unit, r.currency + ' ' + r.amount.toLocaleString('en-US') + ', due ' + r.due + '. Mark it paid in YallaPMS if it was cashed.', '#finances/outstanding');
    }
    const noAmt = (S.bookings || []).filter((b) => b.counted && b.net == null && b.company == null && b.rule !== 'zero');
    if (noAmt.length) add('medium', 'Outstanding guest payment', noAmt.length + ' booking(s) have no amount entered', noAmt.slice(0, 3).map((b) => (b.guest || 'Guest') + ' · ' + b.unit + ' · ' + b.checkIn).join('; '), '#finances/outstanding');
    for (const [c, cur] of Object.entries(F?.currencies || {})) if (cur.availableCash?.stale) add('medium', 'Finance', c + ' bank balance is out of date', 'Last figure ' + cur.availableCash.asOf + '. Enter the latest statement balance.', '#bank');
  }
  for (const p of B.projects) {
    const st = p.statusEffective;
    if (st === 'Overdue') add('high', 'Project behind schedule', p.name, 'Deadline ' + p.deadline + ' passed', '#progress/project/' + p.id);
    else if (st === 'Blocked') add('high', 'Blocked project', p.name, p.blockers || 'Status is Blocked', '#progress/project/' + p.id);
    else if (st === 'Awaiting Approval') add('medium', 'Outstanding approval', p.name, p.next_action || 'Waiting for your approval', '#progress/project/' + p.id);
    if (p.deadline && st !== 'Completed' && days(p.deadline) >= 0 && days(p.deadline) <= 30) add('medium', 'Upcoming deadline', p.name, 'Deadline ' + p.deadline, '#progress/project/' + p.id);
    if (p.deadline && st !== 'Completed' && /licen|registration|permit|visa/i.test(p.name) && days(p.deadline) > 30 && days(p.deadline) <= 180) add('low', 'Licensing requirement', p.name, 'Deadline ' + p.deadline + ' (' + days(p.deadline) + ' days)', '#progress/project/' + p.id);
    for (const m of p.milestones) if (!m.done && m.due_date && days(m.due_date) <= 7) add(days(m.due_date) < 0 ? 'high' : 'medium', 'Milestone due', m.title, (days(m.due_date) < 0 ? 'Overdue since ' : 'Due ') + m.due_date + ' · ' + p.name, '#progress/project/' + p.id);
    for (const t of p.tasks) if (t.status !== 'Done' && t.due_date && t.due_date < today) add('high', 'Overdue task', t.title, 'Due ' + t.due_date + ' · ' + p.name, '#progress/project/' + p.id);
  }
  for (const t of B.targets) if (t.state === 'At risk' || t.state === 'Behind schedule') add(t.state === 'Behind schedule' ? 'high' : 'medium', 'Target at risk', t.name, t.state + ' · ' + (t.pct ?? '–') + '% achieved, deadline ' + t.deadline, '#progress/targets');
  const order = { high: 0, medium: 1, low: 2 };
  return items.sort((a, b) => order[a.urgency] - order[b.urgency]);
}

// ---------------- rule-based business manager (no AI API: facts, forecasts and recommendations are separated)
const fmt = (n) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
export function briefing(db, B, S, F, A, today) {
  const facts = [], forecasts = [], recs = [];
  if (!S) facts.push('Finance data is unavailable right now (YallaPMS not reachable).');
  for (const [c, f] of Object.entries(F?.currencies || {})) {
    facts.push(c + ': company income this month ' + fmt(f.companyRevenueMonth) + ' (gross bookings ' + fmt(f.grossBookingRevenueMonth) + ', of which ' + fmt(f.ownerShareMonth) + ' belongs to owners); rent out ' + fmt(f.companyExpensesMonth) + '; net ' + fmt(f.netProfitMonth) + '.');
    if (f.availableCash) facts.push(c + ' bank balance ' + fmt(f.availableCash.amount) + ' as of ' + f.availableCash.asOf + (f.availableCash.stale ? ' (out of date)' : '') + '.');
    if (f.upcoming30.count) facts.push(c + ': ' + f.upcoming30.count + ' rent cheque(s) due in the next 30 days, total ' + fmt(f.upcoming30.amount) + '.');
    if (f.forecastExtraMonth) forecasts.push(c + ': up to ' + fmt(f.forecastExtraMonth) + ' more company income this month if units reach the target occupancy (forecast, not booked).');
    if (f.monthEndCash != null) forecasts.push(c + ' month-end cash forecast: ' + fmt(f.monthEndCash) + '.');
    if (f.outstanding.bookingsWithoutAmount) recs.push('Enter the amounts for ' + f.outstanding.bookingsWithoutAmount + ' ' + c + ' booking(s) in YallaPMS so income is complete.');
    if (f.availableCash?.stale) recs.push('Update the ' + c + ' bank balance from the latest statement.');
    if (!f.revenueTarget) recs.push('Set a monthly ' + c + ' company revenue target so progress can be tracked.');
  }
  const ex = B.exec;
  facts.push(ex.activeProperties != null ? ex.activeProperties + ' active properties.' : 'Active properties: Data Unavailable.');
  facts.push(ex.activeProjects + ' active projects, ' + ex.completedMilestones + ' of ' + ex.totalMilestones + ' milestones completed, ' + ex.outstandingTasks + ' open tasks (' + ex.overdueTasks + ' overdue).');
  const since = new Date(Date.now() - 24 * 3600e3).toISOString();
  const changes = db.prepare('SELECT * FROM cc_activity WHERE ts >= ? AND user != ? ORDER BY id DESC LIMIT 20').all(since, 'system');
  const behind = B.projects.filter((p) => ['Overdue', 'Blocked'].includes(p.statusEffective));
  for (const p of behind) recs.push('Unblock "' + p.name + '": ' + (p.blockers || p.statusEffective));
  for (const p of B.projects.filter((p) => p.statusEffective === 'Awaiting Approval')) recs.push('Decide on "' + p.name + '" (awaiting your approval).');
  const noMs = B.projects.filter((p) => !p.milestones.length && p.statusEffective !== 'Completed');
  if (noMs.length) recs.push('Add milestones to ' + noMs.map((p) => '"' + p.name + '"').join(', ') + ' so progress can be measured.');
  // revenue opportunities: units with the biggest forecast gap this month (forecast)
  const opp = [];
  for (const [c, cur] of Object.entries(S?.currencies || {})) for (const u of cur.units) if (u.months[0]?.forecastIn > 0) opp.push({ c, label: u.label, v: u.months[0].forecastIn });
  opp.sort((a, b) => b.v - a.v);
  return {
    generatedAt: now(), engine: 'rule-based (no AI service connected; no paid API keys)',
    financial: facts, changes: changes.map((x) => x.action + ': ' + (x.detail || x.entity) + ' (' + x.user + ')'),
    priorities: A.slice(0, 5).map((a) => a.type + ': ' + a.title + (a.detail ? ' · ' + a.detail : '')),
    behind: behind.map((p) => p.name + ' (' + p.statusEffective + ')'),
    commitments: Object.values(F?.currencies || {}).flatMap((f) => f.upcoming30.items.map((i) => f.currency + ' ' + fmt(i.amount) + ' · ' + i.unit + ' · due ' + i.due)),
    opportunities: opp.slice(0, 3).map((o) => o.label + ': ' + o.c + ' ' + fmt(o.v) + ' unbooked at target occupancy this month (forecast)'),
    risks: [...(S?.unitRules || []).filter((u) => u.unsure && (u.rule === 'managed' || u.rule === 'lease')).map((u) => u.label + ': fee or terms marked unsure'), ...behind.map((p) => p.name + ' is ' + p.statusEffective)],
    forecasts, recommendations: [...new Set(recs)],
  };
}

export const QUESTIONS = ['How is my business doing this month?', 'What should I focus on today?', 'Can I afford to onboard another property?', 'Which properties are generating the most company profit?', 'Why are we behind our revenue target?', 'What is preventing company registration from progressing?', 'What can I do to improve cash flow?', 'Which projects require my approval?'];
export function answer(q, ctx) {
  const { B, S, F, A, BR } = ctx; const s = String(q || '').toLowerCase();
  const ans = (facts, forecasts = [], recommendations = []) => ({ question: q, engine: BR.engine, facts, forecasts, recommendations });
  if (/doing|this month|overview|how is/.test(s)) return ans(BR.financial, BR.forecasts, BR.recommendations.slice(0, 3));
  if (/focus|today|priorit/.test(s)) return ans(A.length ? A.slice(0, 8).map((a) => a.type + ': ' + a.title + ' · ' + a.detail) : ['Nothing flagged for today from the recorded data.']);
  if (/afford|onboard/.test(s)) {
    const f = F?.currencies?.AED; const facts = [];
    if (f?.availableCash) facts.push('AED bank balance ' + fmt(f.availableCash.amount) + ' as of ' + f.availableCash.asOf + '.'); else facts.push('AED bank balance: Data Unavailable.');
    if (f) facts.push('AED rent cheques due in the next 30 days: ' + fmt(f.upcoming30.amount) + '.');
    const ob = B.projects.filter((p) => /onboard/i.test(p.name) && p.budget != null);
    return ans(facts, f?.monthEndCash != null ? ['AED month-end cash forecast ' + fmt(f.monthEndCash) + '.'] : [],
      [ob.length ? 'Compare the onboarding budget (' + ob.map((p) => p.budget_ccy + ' ' + fmt(p.budget)).join(', ') + ') with the cash after commitments.' : 'Not enough data to answer: no onboarding project with a setup budget exists. Create one with its budget and expected company revenue.']);
  }
  if (/profit|most|best propert/.test(s)) {
    const rows = [];
    for (const [c, cur] of Object.entries(S?.currencies || {})) for (const u of cur.units) {
      const inc = u.months.reduce((a, m) => a + m.confirmedIn, 0); const rent = (S.rent || []).filter((r) => String(r.unitId) === String(u.id) && r.inWindow).reduce((a, r) => a + r.amount, 0);
      if (inc || rent) rows.push({ t: u.label + ': ' + c + ' ' + fmt(r2(inc - rent)) + ' (company income ' + fmt(inc) + (rent ? ' − rent ' + fmt(rent) : '') + ')', c, v: inc - rent });
    }
    rows.sort((a, b) => a.c.localeCompare(b.c) || b.v - a.v);
    return ans(rows.length ? ['Confirmed company share across ' + S.months[0].label + ' to ' + S.months[S.months.length - 1].label + ', minus rent cheques in the same window. Currencies are not mixed.', ...rows.map((r) => r.t)] : ['Data Unavailable.']);
  }
  if (/behind|revenue target/.test(s)) {
    const t = B.targets.filter((x) => x.metric.startsWith('company_revenue'));
    if (!t.length) return ans(['No revenue target is set, so there is nothing to be behind. Set one under Targets.']);
    return ans(t.map((x) => x.name + ': ' + (x.current ?? 'Data Unavailable') + ' of ' + x.target_value + ' (' + x.state + ')'), BR.forecasts, BR.recommendations.filter((r) => /amount|occupancy/i.test(r)));
  }
  if (/registration|licen/.test(s)) {
    const p = B.projects.filter((x) => /registration|licen/i.test(x.name));
    if (!p.length) return ans(['No registration project recorded.']);
    return ans(p.flatMap((x) => [x.name + ' · ' + x.statusEffective + ' · progress ' + (x.progress ?? 'Not Set') + (x.progress != null ? '%' : ''), ...x.milestones.filter((m) => !m.done).map((m) => 'Open milestone: ' + m.title), x.blockers ? 'Blocker: ' + x.blockers : 'No blocker recorded.']), [], ['Record the remaining registration steps as milestones and add any blocker so the reason is visible.']);
  }
  if (/cash ?flow|improve cash/.test(s)) return ans(BR.financial.filter((x) => /bank|rent|income/.test(x)), BR.forecasts, [...BR.recommendations.filter((r) => /amount|bank|cheque/i.test(r)), ...BR.opportunities.map((o) => 'Fill gaps: ' + o)]);
  if (/approv/.test(s)) { const p = B.projects.filter((x) => x.statusEffective === 'Awaiting Approval'); return ans(p.length ? p.map((x) => x.name + (x.next_action ? ' · ' + x.next_action : '')) : ['No project is awaiting approval.']); }
  return ans(['I can only answer from recorded data, and no AI service is connected (no paid API). Try one of the listed questions.']);
}

// ---------------- HTTP routes under /api/cc/*
export async function handle(p, req, ctx) {
  const { db, sess, readBody, getSummary } = ctx;
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dubai' }).format(new Date());
  const owner = sess.role === 'owner';
  const body = async () => { try { return JSON.parse((await readBody(req)) || '{}'); } catch { throw new Bad('invalid JSON'); } };
  const ok = (code, data) => ({ code, data });
  try {
    if (req.method === 'GET') {
      const S = await getSummary();
      const B = board(db, S, today);
      if (p === '/api/cc/board') { if (!owner) { B.tasks = (B.tasks || []).filter((t) => !t.my_work); } return ok(200, B); }
      const F = financeOverview(S, B.targets, today);
      if (p === '/api/cc/finance') return ok(200, { overview: F, ownerStatements: ownerStatements(S) });
      const A = attention(B, S, F, today);
      if (p === '/api/cc/attention') return ok(200, A);
      const BR = briefing(db, B, S, F, A, today);
      if (p === '/api/cc/briefing') return ok(200, { briefing: BR, questions: QUESTIONS });
      if (p === '/api/cc/ask') return ok(200, answer(new URL(req.url, 'http://x').searchParams.get('q'), { B, S, F, A, BR }));
      if (p === '/api/cc/timeline') {
        const u = new URL(req.url, 'http://x').searchParams;
        const w = [], a = [];
        if (u.get('dept')) { w.push('dept_id=?'); a.push(+u.get('dept')); }
        if (u.get('project')) { w.push('project_id=?'); a.push(+u.get('project')); }
        if (isDate(u.get('from'))) { w.push("coalesce(event_date,substr(ts,1,10))>=?"); a.push(u.get('from')); }
        if (isDate(u.get('to'))) { w.push("coalesce(event_date,substr(ts,1,10))<=?"); a.push(u.get('to')); }
        const rows = db.prepare('SELECT a.*, d.name dept, p.name project FROM cc_activity a LEFT JOIN cc_departments d ON d.id=a.dept_id LEFT JOIN cc_projects p ON p.id=a.project_id' + (w.length ? ' WHERE ' + w.map((x) => 'a.' + x).join(' AND ') : '') + ' ORDER BY coalesce(a.event_date,substr(a.ts,1,10)) DESC, a.id DESC LIMIT 300').all(...a);
        let bank = [];
        if (!u.get('dept') && !u.get('project')) bank = (ctx.bankHistory ? ctx.bankHistory() : []).filter((b) => (!isDate(u.get('from')) || b.as_of >= u.get('from')) && (!isDate(u.get('to')) || b.as_of <= u.get('to'))).map((b) => ({ id: 'bank' + b.id, event_date: b.as_of, ts: b.set_at, user: b.set_by, dept: 'Finance', entity: 'bank balance', action: 'bank balance recorded', detail: b.currency + ' ' + fmt(b.amount) + (b.note ? ' · ' + String(b.note).slice(0, 80) : '') }));
        return ok(200, [...rows, ...bank].sort((x, y) => String(y.event_date || y.ts).localeCompare(String(x.event_date || x.ts))));
      }
      return ok(404, { error: 'not found' });
    }
    // ---- writes: owner only, audited
    if (!owner) return ok(403, { error: 'Only the owner can change Business Progress.' });
    const b = await body();
    let m;
    if (p === '/api/cc/departments' && req.method === 'POST') {
      const name = str(b.name, 80, true);
      const r = db.prepare('INSERT INTO cc_departments (name,responsible,budget,budget_ccy,notes,custom,sort,created_at) VALUES (?,?,?,?,?,1,100,?)').run(name, str(b.responsible, 120), numOrNull(b.budget), oneOf(b.budget_ccy, ['AED', 'ZAR'], 'currency', 'AED'), str(b.notes, 1000), now());
      log(db, sess.user, { entity: 'department', entity_id: Number(r.lastInsertRowid), dept_id: Number(r.lastInsertRowid), action: 'department created', detail: name });
      return ok(201, { id: Number(r.lastInsertRowid) });
    }
    if ((m = /^\/api\/cc\/departments\/(\d+)$/.exec(p)) && req.method === 'PATCH') {
      const d = db.prepare('SELECT * FROM cc_departments WHERE id=?').get(+m[1]); if (!d) return ok(404, { error: 'not found' });
      db.prepare('UPDATE cc_departments SET responsible=?, budget=?, budget_ccy=?, notes=? WHERE id=?').run(b.responsible !== undefined ? str(b.responsible, 120) : d.responsible, b.budget !== undefined ? numOrNull(b.budget) : d.budget, oneOf(b.budget_ccy, ['AED', 'ZAR'], 'currency', d.budget_ccy), b.notes !== undefined ? str(b.notes, 1000) : d.notes, d.id);
      log(db, sess.user, { entity: 'department', entity_id: d.id, dept_id: d.id, action: 'department updated', detail: d.name });
      return ok(200, { ok: true });
    }
    const projFields = (b, cur = {}) => {
      const g = (k) => (b[k] !== undefined ? b[k] : cur[k]);
      const deptId = numOrNull(g('dept_id')); if (deptId !== null && !db.prepare('SELECT 1 FROM cc_departments WHERE id=?').get(deptId)) throw new Bad('unknown department');
      const v = { dept_id: deptId, name: str(g('name'), 160, true), description: str(g('description'), 2000), assignee: str(g('assignee'), 120), priority: oneOf(g('priority'), PRIORITIES, 'priority', 'Medium'),
        status: oneOf(g('status'), STATUSES, 'status', 'Not Started'), start_date: dateOrNull(g('start_date'), 'start date'), deadline: dateOrNull(g('deadline'), 'deadline'), budget: numOrNull(g('budget')), budget_ccy: oneOf(g('budget_ccy'), ['AED', 'ZAR'], 'currency', 'AED'),
        actual_spend: numOrNull(g('actual_spend')), dependencies: str(g('dependencies'), 1000), notes: str(g('notes'), 4000), documents: str(g('documents'), 2000), blockers: str(g('blockers'), 1000), next_action: str(g('next_action'), 500) };
      if (v.start_date && v.deadline && v.deadline < v.start_date) throw new Bad('deadline is before the start date');
      return v;
    };
    if (p === '/api/cc/projects' && req.method === 'POST') {
      const v = projFields(b); const t = now();
      const r = db.prepare('INSERT INTO cc_projects (dept_id,name,description,assignee,priority,status,start_date,deadline,budget,budget_ccy,actual_spend,dependencies,notes,documents,blockers,next_action,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
        .run(v.dept_id, v.name, v.description, v.assignee, v.priority, v.status, v.start_date, v.deadline, v.budget, v.budget_ccy, v.actual_spend, v.dependencies, v.notes, v.documents, v.blockers, v.next_action, t, t);
      const id = Number(r.lastInsertRowid);
      log(db, sess.user, { entity: 'project', entity_id: id, project_id: id, dept_id: v.dept_id, action: 'project created', detail: v.name });
      return ok(201, { id });
    }
    if ((m = /^\/api\/cc\/projects\/(\d+)$/.exec(p))) {
      const cur = db.prepare('SELECT * FROM cc_projects WHERE id=?').get(+m[1]); if (!cur) return ok(404, { error: 'not found' });
      if (req.method === 'DELETE') { db.prepare('DELETE FROM cc_milestones WHERE project_id=?').run(cur.id); db.prepare('DELETE FROM cc_tasks WHERE project_id=?').run(cur.id); db.prepare('DELETE FROM cc_projects WHERE id=?').run(cur.id); log(db, sess.user, { entity: 'project', entity_id: cur.id, dept_id: cur.dept_id, action: 'project deleted', detail: cur.name }); return ok(200, { ok: true }); }
      if (req.method === 'PATCH') {
        const v = projFields(b, cur);
        if (b.manual_pct !== undefined) { const mp = numOrNull(b.manual_pct); if (mp !== null && (mp < 0 || mp > 100)) throw new Bad('percentage must be 0 to 100'); db.prepare('UPDATE cc_projects SET manual_pct=? WHERE id=?').run(mp === null ? null : Math.round(mp), cur.id); if (Object.keys(b).length === 1) { log(db, sess.user, { entity: 'project', entity_id: cur.id, project_id: cur.id, dept_id: cur.dept_id, action: 'percentage set by hand', detail: cur.name + ': ' + (mp === null ? 'auto' : Math.round(mp) + '%') }); return ok(200, { ok: true }); } }
        db.prepare('UPDATE cc_projects SET dept_id=?,name=?,description=?,assignee=?,priority=?,status=?,start_date=?,deadline=?,budget=?,budget_ccy=?,actual_spend=?,dependencies=?,notes=?,documents=?,blockers=?,next_action=?,updated_at=? WHERE id=?')
          .run(v.dept_id, v.name, v.description, v.assignee, v.priority, v.status, v.start_date, v.deadline, v.budget, v.budget_ccy, v.actual_spend, v.dependencies, v.notes, v.documents, v.blockers, v.next_action, now(), cur.id);
        const changed = Object.keys(v).filter((k) => String(v[k] ?? '') !== String(cur[k] ?? ''));
        log(db, sess.user, { entity: 'project', entity_id: cur.id, project_id: cur.id, dept_id: v.dept_id, action: v.status !== cur.status ? 'status ' + cur.status + ' → ' + v.status : 'project updated', detail: v.name + (changed.length ? ' (' + changed.join(', ') + ')' : '') });
        return ok(200, { ok: true });
      }
    }
    if ((m = /^\/api\/cc\/projects\/(\d+)\/milestones$/.exec(p)) && req.method === 'POST') {
      const pr = db.prepare('SELECT * FROM cc_projects WHERE id=?').get(+m[1]); if (!pr) return ok(404, { error: 'not found' });
      const w = numOrNull(b.weight) ?? 1; if (w <= 0 || w > 1000) throw new Bad('weight must be between 0 and 1000');
      const r = db.prepare('INSERT INTO cc_milestones (project_id,title,weight,due_date,created_at) VALUES (?,?,?,?,?)').run(pr.id, str(b.title, 200, true), w, dateOrNull(b.due_date, 'due date'), now());
      log(db, sess.user, { entity: 'milestone', entity_id: Number(r.lastInsertRowid), project_id: pr.id, dept_id: pr.dept_id, action: 'milestone added', detail: b.title });
      return ok(201, { id: Number(r.lastInsertRowid) });
    }
    if ((m = /^\/api\/cc\/milestones\/(\d+)$/.exec(p))) {
      const ms = db.prepare('SELECT m.*, p.dept_id FROM cc_milestones m JOIN cc_projects p ON p.id=m.project_id WHERE m.id=?').get(+m[1]); if (!ms) return ok(404, { error: 'not found' });
      if (req.method === 'DELETE') { db.prepare('DELETE FROM cc_milestones WHERE id=?').run(ms.id); log(db, sess.user, { entity: 'milestone', entity_id: ms.id, project_id: ms.project_id, dept_id: ms.dept_id, action: 'milestone deleted', detail: ms.title }); return ok(200, { ok: true }); }
      if (req.method === 'PATCH') {
        const done = b.done === undefined ? !!ms.done : !!b.done;
        // 15 Dec 2026: evidence optional (one-tap tick on the phone); the tick is recorded in the audit history.
        const w = b.weight === undefined ? ms.weight : numOrNull(b.weight); if (!(w > 0 && w <= 1000)) throw new Bad('weight must be between 0 and 1000');
        db.prepare('UPDATE cc_milestones SET title=?, weight=?, done=?, done_at=?, due_date=?, evidence=? WHERE id=?').run(b.title !== undefined ? str(b.title, 200, true) : ms.title, w, done ? 1 : 0, done ? (ms.done_at || today) : null, b.due_date !== undefined ? dateOrNull(b.due_date, 'due date') : ms.due_date, b.evidence !== undefined ? str(b.evidence, 500) : ms.evidence, ms.id);
        log(db, sess.user, { entity: 'milestone', entity_id: ms.id, project_id: ms.project_id, dept_id: ms.dept_id, action: done && !ms.done ? 'milestone completed' : !done && ms.done ? 'milestone reopened' : 'milestone updated', detail: ms.title, event_date: today });
        return ok(200, { ok: true });
      }
    }
    if ((m = /^\/api\/cc\/projects\/(\d+)\/tasks$/.exec(p)) && req.method === 'POST') {
      const pr = db.prepare('SELECT * FROM cc_projects WHERE id=?').get(+m[1]); if (!pr) return ok(404, { error: 'not found' });
      const parent = numOrNull(b.parent_id); if (parent !== null && !db.prepare('SELECT 1 FROM cc_tasks WHERE id=? AND project_id=?').get(parent, pr.id)) throw new Bad('unknown parent task');
      const r = db.prepare('INSERT INTO cc_tasks (project_id,parent_id,title,assignee,due_date,created_at) VALUES (?,?,?,?,?,?)').run(pr.id, parent, str(b.title, 200, true), str(b.assignee, 120), dateOrNull(b.due_date, 'due date'), now());
      log(db, sess.user, { entity: 'task', entity_id: Number(r.lastInsertRowid), project_id: pr.id, dept_id: pr.dept_id, action: 'task added', detail: b.title });
      return ok(201, { id: Number(r.lastInsertRowid) });
    }
    if (p === '/api/cc/tasks' && req.method === 'POST') {
      const pid = numOrNull(b.project_id); if (pid !== null && !db.prepare('SELECT 1 FROM cc_projects WHERE id=?').get(pid)) throw new Bad('unknown project');
      const st = oneOf(b.status, ['Open', 'Waiting', 'Done'], 'status', 'Open');
      const r = db.prepare('INSERT INTO cc_tasks (project_id,title,status,due_date,done_at,created_at) VALUES (?,?,?,?,?,?)').run(pid, str(b.title, 200, true), st, dateOrNull(b.due_date, 'date'), st === 'Done' ? today : null, now());
      log(db, sess.user, { entity: 'task', entity_id: Number(r.lastInsertRowid), project_id: pid, action: 'task added', detail: b.title });
      return ok(201, { id: Number(r.lastInsertRowid) });
    }
    if ((m = /^\/api\/cc\/tasks\/(\d+)$/.exec(p))) {
      const t = db.prepare('SELECT t.*, p.dept_id FROM cc_tasks t LEFT JOIN cc_projects p ON p.id=t.project_id WHERE t.id=?').get(+m[1]); if (!t) return ok(404, { error: 'not found' });
      if (req.method === 'DELETE') { db.prepare('DELETE FROM cc_tasks WHERE id=? OR parent_id=?').run(t.id, t.id); log(db, sess.user, { entity: 'task', entity_id: t.id, project_id: t.project_id, dept_id: t.dept_id, action: 'task deleted', detail: t.title }); return ok(200, { ok: true }); }
      if (req.method === 'PATCH') {
        const status = oneOf(b.status, ['Open', 'Waiting', 'Done'], 'status', t.status);
        if (b.manual_pct !== undefined) { const mp = numOrNull(b.manual_pct); if (mp !== null && (mp < 0 || mp > 100)) throw new Bad('percentage must be 0 to 100'); db.prepare('UPDATE cc_tasks SET manual_pct=? WHERE id=?').run(mp === null ? null : Math.round(mp), t.id); }
        if (b.project_id !== undefined) { const pid = numOrNull(b.project_id); if (pid !== null && !db.prepare('SELECT 1 FROM cc_projects WHERE id=?').get(pid)) throw new Bad('unknown project'); db.prepare('UPDATE cc_tasks SET project_id=? WHERE id=?').run(pid, t.id); }
        db.prepare('UPDATE cc_tasks SET title=?, assignee=?, due_date=?, status=?, done_at=? WHERE id=?').run(b.title !== undefined ? str(b.title, 200, true) : t.title, b.assignee !== undefined ? str(b.assignee, 120) : t.assignee, b.due_date !== undefined ? dateOrNull(b.due_date, 'due date') : t.due_date, status, status === 'Done' ? (t.done_at || today) : null, t.id);
        log(db, sess.user, { entity: 'task', entity_id: t.id, project_id: t.project_id, dept_id: t.dept_id, action: status === 'Done' && t.status !== 'Done' ? 'task completed' : 'task updated', detail: t.title, event_date: today });
        return ok(200, { ok: true });
      }
    }
    const tgtFields = (b, cur = {}) => {
      const g = (k) => (b[k] !== undefined ? b[k] : cur[k]);
      const v = { name: str(g('name'), 160, true), metric: oneOf(g('metric'), Object.keys(METRICS), 'metric', 'manual'), period: oneOf(g('period'), PERIODS, 'period', 'monthly'), direction: oneOf(g('direction'), ['increase', 'decrease'], 'direction', 'increase'),
        start_value: numOrNull(g('start_value')), target_value: numOrNull(g('target_value')), manual_current: numOrNull(g('manual_current')), start_date: dateOrNull(g('start_date'), 'start date'), deadline: dateOrNull(g('deadline'), 'deadline') };
      if (v.target_value === null) throw new Bad('target value is required');
      if (!v.start_date || !v.deadline) throw new Bad('start date and deadline are required');
      if (v.deadline < v.start_date) throw new Bad('deadline is before the start date');
      return v;
    };
    if (p === '/api/cc/targets' && req.method === 'POST') {
      const v = tgtFields(b); const t = now();
      if (v.start_value === null && v.metric !== 'manual') { const S = await getSummary(); const mv = metricsFromSummary(S, db)[v.metric]; if (mv !== undefined) v.start_value = mv; } // starting position from live data
      const r = db.prepare('INSERT INTO cc_targets (name,metric,period,direction,start_value,target_value,manual_current,start_date,deadline,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(v.name, v.metric, v.period, v.direction, v.start_value, v.target_value, v.manual_current, v.start_date, v.deadline, t, t);
      log(db, sess.user, { entity: 'target', entity_id: Number(r.lastInsertRowid), action: 'target created', detail: v.name + ' → ' + v.target_value });
      return ok(201, { id: Number(r.lastInsertRowid) });
    }
    if ((m = /^\/api\/cc\/targets\/(\d+)$/.exec(p))) {
      const cur = db.prepare('SELECT * FROM cc_targets WHERE id=?').get(+m[1]); if (!cur) return ok(404, { error: 'not found' });
      if (req.method === 'DELETE') { db.prepare('DELETE FROM cc_targets WHERE id=?').run(cur.id); log(db, sess.user, { entity: 'target', entity_id: cur.id, action: 'target deleted', detail: cur.name }); return ok(200, { ok: true }); }
      if (req.method === 'PATCH') { const v = tgtFields(b, cur); db.prepare('UPDATE cc_targets SET name=?,metric=?,period=?,direction=?,start_value=?,target_value=?,manual_current=?,start_date=?,deadline=?,updated_at=? WHERE id=?').run(v.name, v.metric, v.period, v.direction, v.start_value, v.target_value, v.manual_current, v.start_date, v.deadline, now(), cur.id); log(db, sess.user, { entity: 'target', entity_id: cur.id, action: 'target updated', detail: v.name }); return ok(200, { ok: true }); }
    }
    if (p === '/api/cc/agents' && req.method === 'POST') {
      const pid = numOrNull(b.project_id); if (pid !== null && !db.prepare('SELECT 1 FROM cc_projects WHERE id=?').get(pid)) throw new Bad('unknown project');
      const r = db.prepare('INSERT INTO cc_agents (name,kind,project_id,repo,created_at) VALUES (?,?,?,?,?)').run(str(b.name, 120, true), oneOf(b.kind, ['AI agent', 'Software engineer'], 'kind', 'AI agent'), pid, str(b.repo, 300), now());
      log(db, sess.user, { entity: 'agent', entity_id: Number(r.lastInsertRowid), project_id: pid, action: 'agent added', detail: b.name });
      return ok(201, { id: Number(r.lastInsertRowid) });
    }
    if ((m = /^\/api\/cc\/agents\/(\d+)\/token$/.exec(p)) && req.method === 'POST') {
      const a = db.prepare('SELECT * FROM cc_agents WHERE id=?').get(+m[1]); if (!a) return ok(404, { error: 'not found' });
      const tok = crypto.randomBytes(32).toString('base64url');
      db.prepare('UPDATE cc_agent_tokens SET revoked=1 WHERE agent_id=?').run(a.id);
      db.prepare('INSERT INTO cc_agent_tokens (agent_id,sha256,created_at) VALUES (?,?,?)').run(a.id, crypto.createHash('sha256').update(tok).digest('hex'), now());
      log(db, sess.user, { entity: 'agent', entity_id: a.id, action: 'agent API token issued', detail: a.name + ' (previous tokens revoked)' });
      return ok(201, { token: tok, note: 'Shown once. Only a hash is stored.' });
    }
    if ((m = /^\/api\/cc\/agents\/(\d+)$/.exec(p)) && req.method === 'DELETE') { const a = db.prepare('SELECT * FROM cc_agents WHERE id=?').get(+m[1]); if (!a) return ok(404, { error: 'not found' }); db.prepare('DELETE FROM cc_agent_tokens WHERE agent_id=?').run(a.id); db.prepare('DELETE FROM cc_agents WHERE id=?').run(a.id); log(db, sess.user, { entity: 'agent', entity_id: a.id, action: 'agent removed', detail: a.name }); return ok(200, { ok: true }); }
    return ok(404, { error: 'not found' });
  } catch (e) {
    if (e instanceof Bad) return ok(400, { error: e.message });
    if (/UNIQUE/.test(e.message)) return ok(400, { error: 'That name already exists.' });
    throw e;
  }
}

// Agents submit structured progress with their own bearer token (no browser session). POST /api/cc/agent-update
export async function agentUpdate(req, db, readBody) {
  const m = /^Bearer ([A-Za-z0-9_-]{40,100})$/.exec(req.headers.authorization || '');
  if (!m) return { code: 401, data: { error: 'Missing token' } };
  const h = crypto.createHash('sha256').update(m[1]).digest('hex');
  const row = db.prepare('SELECT t.agent_id, a.name, a.project_id FROM cc_agent_tokens t JOIN cc_agents a ON a.id=t.agent_id WHERE t.sha256=? AND t.revoked=0').get(h);
  if (!row) return { code: 401, data: { error: 'Invalid token' } };
  let b; try { b = JSON.parse((await readBody(req)) || '{}'); } catch { return { code: 400, data: { error: 'invalid JSON' } }; }
  try {
    const f = { current_task: str(b.current_task, 300), last_activity: str(b.activity, 500, true), deliverables: str(b.deliverables, 2000), outstanding: str(b.outstanding, 2000), errors: str(b.errors, 1000), blockers: str(b.blockers, 1000), commits: str(b.commits, 1000), pull_requests: str(b.pull_requests, 1000), test_status: str(b.test_status, 200), preview_url: str(b.preview_url, 300), deploy_status: str(b.deploy_status, 200) };
    if (f.preview_url && !/^https:\/\//.test(f.preview_url)) throw new Bad('preview_url must be https');
    const sets = Object.entries(f).filter(([, v]) => v !== null);
    db.prepare('UPDATE cc_agents SET ' + sets.map(([k]) => k + '=?').join(',') + ', last_activity_at=? WHERE id=?').run(...sets.map(([, v]) => v), now(), row.agent_id);
    log(db, 'agent:' + row.name, { entity: 'agent', entity_id: row.agent_id, project_id: row.project_id, action: 'agent progress update', detail: f.last_activity });
    return { code: 200, data: { ok: true } };
  } catch (e) { if (e instanceof Bad) return { code: 400, data: { error: e.message } }; throw e; }
}
