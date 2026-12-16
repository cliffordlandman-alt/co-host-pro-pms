export function bedroomCount(property) {
  if (Number.isInteger(property?.bedrooms) && property.bedrooms >= 0) return Math.max(1, property.bedrooms);
  for (const label of [property?.bedroomType, property?.name]) {
    if (/\bstudio\b/i.test(label || '')) return 1;
    const match = (label || '').match(/\b(\d+)\s*[- ]?\s*(?:bedrooms?|beds?|br)\b/i);
    if (match) return Math.max(1, Number(match[1]));
  }
  return null;
}
/**
 * The one booking calculation (preview, booking edit, import; statements add up its results).
 * feeBasis "gross" (standard): management % of net revenue (guest total less VAT and tourism); the channel line is the
 * channel's actual fees (channelFees, e.g. from the Airbnb reservation breakdown) when known, else channel % of net revenue.
 * feeBasis "net-payout": the channel line is the channel's actual fees for the booking (channelFees, from the
 * booking breakdown) and management is a % of the net payout (guest total minus those fees); never a % guess.
 * feeBasis "airbnb-payout": Airbnb's host figures, used where the guest-paid total isn't known (Airbnb's host export
 * doesn't show it). total = Airbnb's gross earnings (accommodation + cleaning fee), payout = the exact amount Airbnb
 * paid out, channelFees = Airbnb's host service fee (optional). The channel line is gross − payout (what Airbnb
 * actually kept, including its own rounding of up to 1.00); management is a % of the payout.
 */
function bookingFinanceCore({ total, managementPercent, cleaningFee = 0, nights, rooms, dubai, vatRate = dubai ? 5 : 0, tourismRate = 10, tourismEnabled = dubai, channelPercent = 0, deductCleaning = true, feeBasis = 'gross', channelFees = null, payout = null, platform = null, vatRegistered = false, airbnbNetPayoutRule = true, managementOnCleaningFee = false, cleaningFeeIncludesVat = false }) {
  const cents = (v, label) => {
    if (!/^\d+(\.\d{1,2})?$/.test(String(v))) throw new Error(`Enter a valid ${label} with up to two decimal places`);
    const n = Math.round(Number(v) * 100);
    if (!Number.isSafeInteger(n) || n > 9999999999) throw new Error(`${label} is too large`);
    return n;
  };
  const totalCents = cents(total, 'booking total');
  const percent = cents(managementPercent, 'management percentage');
  const channel = cents(channelPercent, 'channel percentage');
  // Raju (finance), 16 Dec 2026: the company is not VAT-registered, so no VAT is applied or assumed anywhere.
  if (!vatRegistered) vatRate = 0;
  const vatPercent = cents(vatRate, 'VAT percentage');
  if (channel > 10000 || vatPercent > 10000) throw new Error('Fee percentages must be between 0 and 100');
  if (percent > 10000) throw new Error('Management percentage must be between 0 and 100');
  if (!Number.isInteger(nights) || nights < 1) throw new Error('Checkout must be after check-in');
  if (tourismEnabled && (!Number.isInteger(rooms) || rooms < 1 || rooms > 100)) throw new Error('Enter the number of bedrooms; a studio counts as one');
  if (!['gross', 'net-payout', 'airbnb-payout'].includes(feeBasis)) throw new Error('Unknown fee basis');
  // Management % base: the cleaning fee is included (current behaviour) unless the company setting
  // managementOnCleaningFee is switched off (pending Clifford, 16 Dec 2026).
  const cleanForBase = managementOnCleaningFee ? 0 : cents(cleaningFee, 'cleaning fee');
  const mgmtOn = base => Math.round(Math.max(0, base - cleanForBase) * percent / 10000);
  // VAT inside the cleaning fee: separated only when the company is VAT-registered and the cleaning fee is set as VAT-inclusive.
  const cleaningVat = vatRegistered && cleaningFeeIncludesVat;
  // Clifford, 16 Dec 2026: if the cleaning fee is VAT-inclusive (only possible when VAT-registered), separate its VAT.
  const splitCleaningVat = (f) => {
    if (!cleaningVat || f.vatAmount == null) return f;
    const c = Math.round(Number(f.cleaningFee ?? cleaningFee) * 100);
    const cv = c - Math.round(c * 10000 / (10000 + vatPercent));
    return { ...f, cleaningFeeVat: cv / 100, cleaningFeeExVat: (c - cv) / 100 };
  };
  // Airbnb rule (Raju, 16 Dec 2026): management % is worked out AFTER Airbnb's fees, on the booking's actual Airbnb
  // net payout (the exact payout when known, else guest total minus Airbnb's actual fees). Never a flat percentage.
  // Unknown net payout: the booking is flagged (returned, not thrown) and carries no split.
  if (platform === 'airbnb' && airbnbNetPayoutRule) {
    const has = v => v != null && String(v).trim() !== '';
    const tourism = tourismEnabled ? cents(tourismRate, "tourism rate") * rooms * Math.min(nights, 30) : 0;
    if (totalCents < tourism) throw new Error('Booking total is less than the tourism fee');
    let paid = null, fees = null;
    if (has(payout)) { paid = cents(payout, 'Airbnb payout'); if (paid > totalCents) throw new Error("Airbnb's payout can't be more than the booking total"); fees = totalCents - paid; }
    else if (has(channelFees)) { fees = cents(channelFees, 'Airbnb fees'); if (fees > totalCents) throw new Error("Airbnb's fees exceed the booking total"); paid = totalCents - fees; }
    const flagged = paid == null;
    const cleaning = deductCleaning ? cents(cleaningFee, 'cleaning deduction') : (cents(cleaningFee, 'cleaning fee'), 0);
    const company = flagged ? 0 : mgmtOn(paid - tourism);
    if (!flagged && company + cleaning + tourism > paid) throw new Error('Management, cleaning and tourism deductions exceed the Airbnb payout');
    return { grossAmount: totalCents / 100, revenue: (totalCents - tourism) / 100, tourismFee: tourism / 100,
      vatAmount: 0, managementPercent: percent / 100, managementAmount: flagged ? null : company / 100,
      ownerAmount: flagged ? null : (paid - company - cleaning - tourism) / 100, channelPercent: !flagged && totalCents ? Math.round(fees * 10000 / totalCents) / 100 : 0,
      channelAmount: flagged ? null : fees / 100, tourismRate: Number(tourismRate), tourismRooms: tourismEnabled ? rooms : 0,
      tourismNights: tourismEnabled ? Math.min(nights, 30) : 0, vatRate: 0, financeMode: flagged ? null : 'inclusive-v1',
      feeBasis: feeBasis === 'gross' ? null : feeBasis, channelFees: flagged ? (has(channelFees) ? Number(channelFees) : null) : fees / 100,
      ...(paid != null && has(payout) ? { airbnbPayout: paid / 100 } : {}), netPayout: flagged ? null : paid / 100,
      airbnbPayoutMissing: flagged, ...(flagged ? { flag: "Airbnb net payout unknown: enter Airbnb's payout or its actual fees for this booking. The management fee is not estimated." } : {}) };
  }
  if (feeBasis === 'airbnb-payout') {
    if (vatPercent > 0 || tourismEnabled) throw new Error("The Airbnb payout fee basis isn't set up for VAT or tourism fees: switch those off for this property or use another fee basis");
    if (payout == null || String(payout).trim() === '') throw new Error("Enter the payout Airbnb sent for this booking (this property is calculated from Airbnb's payout)");
    const paid = cents(payout, 'Airbnb payout');
    if (paid > totalCents) throw new Error("Airbnb's payout can't be more than the gross earnings (accommodation + cleaning fee)");
    let hostFee = null;
    if (channelFees != null && String(channelFees).trim() !== '') {
      hostFee = cents(channelFees, "Airbnb's host service fee");
      const diff = totalCents - hostFee - paid;
      if (Math.abs(diff) > 100) throw new Error(`Gross earnings minus Airbnb's host service fee is ${((totalCents - hostFee) / 100).toFixed(2)}, but the payout is ${(paid / 100).toFixed(2)}: check the figures`);
    }
    const company = mgmtOn(paid);
    const cleaning = deductCleaning ? cents(cleaningFee, 'cleaning deduction') : (cents(cleaningFee, 'cleaning fee'), 0);
    if (company + cleaning > paid) throw new Error('Management and cleaning deductions exceed the Airbnb payout');
    const kept = totalCents - paid;
    return { grossAmount: totalCents / 100, revenue: totalCents / 100, tourismFee: 0, vatAmount: 0, managementPercent: percent / 100, managementAmount: company / 100,
      ownerAmount: (paid - company - cleaning) / 100, channelPercent: totalCents ? Math.round(kept * 10000 / totalCents) / 100 : 0, channelAmount: kept / 100,
      tourismRate: Number(tourismRate), tourismRooms: 0, tourismNights: 0, vatRate: 0, financeMode: 'inclusive-v1', feeBasis: 'airbnb-payout',
      channelFees: hostFee == null ? null : hostFee / 100, airbnbPayout: paid / 100, netPayout: paid / 100, rounding: hostFee == null ? null : (paid - (totalCents - hostFee)) / 100 };
  }
  if (feeBasis === 'net-payout') {
    if (vatPercent > 0 || tourismEnabled) throw new Error("The net-payout fee basis isn't set up for VAT or tourism fees: switch those off for this property or use the standard fee basis");
    if (channelFees == null || String(channelFees).trim() === '') throw new Error("Enter the channel's actual fees for this booking (guest service fee + host service fee from the booking breakdown): this property's management fee is a percentage of the net payout");
    const fees = cents(channelFees, 'channel fees');
    if (fees > totalCents) throw new Error('Channel fees exceed the booking total');
    const netPayout = totalCents - fees;
    const company = mgmtOn(netPayout);
    const cleaning = deductCleaning ? cents(cleaningFee, 'cleaning deduction') : (cents(cleaningFee, 'cleaning fee'), 0);
    if (company + cleaning > netPayout) throw new Error('Management and cleaning deductions exceed the net payout');
    return { grossAmount: totalCents / 100, revenue: totalCents / 100, tourismFee: 0, vatAmount: 0, managementPercent: percent / 100, managementAmount: company / 100,
      ownerAmount: (netPayout - company - cleaning) / 100, channelPercent: totalCents ? Math.round(fees * 10000 / totalCents) / 100 : 0, channelAmount: fees / 100,
      tourismRate: Number(tourismRate), tourismRooms: 0, tourismNights: 0, vatRate: 0, financeMode: 'inclusive-v1', feeBasis: 'net-payout', channelFees: fees / 100, netPayout: netPayout / 100 };
  }
  const tourism = tourismEnabled ? cents(tourismRate, "tourism rate") * rooms * Math.min(nights, 30) : 0;
  if (totalCents < tourism) throw new Error('Booking total is less than the tourism fee');
  const taxable = totalCents - tourism;
  const net = Math.round(taxable * 10000 / (10000 + vatPercent));
  const vat = taxable - net;
  const company = mgmtOn(net);
  // The channel's ACTUAL fees for this booking (e.g. Airbnb's guest + host service fee from the reservation breakdown)
  // when known; the channel % is only an estimate for bookings without them.
  const actualFees = channelFees != null && String(channelFees).trim() !== '' ? cents(channelFees, 'channel fees') : null;
  const channelAmount = actualFees ?? Math.round(net * channel / 10000);
  // deductCleaning follows the property's "Include cleaning costs" setting (same rule as the owner statement).
  const cleaning = deductCleaning ? cents(cleaningFee, 'cleaning deduction') : (cents(cleaningFee, 'cleaning fee'), 0);
  if (company + cleaning + channelAmount > net) throw new Error('Management and cleaning deductions exceed net revenue');
  return { grossAmount: totalCents / 100, revenue: net / 100, tourismFee: tourism / 100,
    vatAmount: vat / 100, managementPercent: percent / 100, managementAmount: company / 100,
    ownerAmount: (net - company - cleaning - channelAmount) / 100, channelPercent: actualFees != null ? (net ? Math.round(actualFees * 10000 / net) / 100 : 0) : channel / 100, channelAmount: channelAmount / 100, tourismRate: Number(tourismRate), tourismRooms: tourismEnabled ? rooms : 0,
    tourismNights: tourismEnabled ? Math.min(nights, 30) : 0, vatRate: vatPercent / 100, financeMode: 'inclusive-v1', feeBasis: null, ...(actualFees != null ? { channelFees: actualFees / 100 } : {}) };
}

// Public entry point. Adds the cleaning-fee VAT split when the company is VAT-registered and the cleaning fee is VAT-inclusive.
export function bookingFinance(args = {}) {
  const f = bookingFinanceCore(args);
  const { vatRegistered = false, cleaningFeeIncludesVat = false, cleaningFee = 0, deductCleaning = true } = args;
  if (!(vatRegistered && cleaningFeeIncludesVat) || f.financeMode == null) return { ...f, cleaningFeeVat: 0, cleaningFeeExVat: Number(cleaningFee) || 0 };
  const c = Math.round(Number(cleaningFee) * 100);
  const pct = Math.round(Number(args.vatRate ?? 5) * 100) || 500;
  const ex = Math.round(c * 10000 / (10000 + pct));
  return { ...f, cleaningFeeVat: (c - ex) / 100, cleaningFeeExVat: ex / 100 };
}
