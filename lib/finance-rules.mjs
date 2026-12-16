// Company-wide finance rules (app_settings key "finance"). Clifford's rules, 16 Dec 2026 5:14 PM Dubai, override earlier answers.
//  - vatRegistered: false. The company is not VAT-registered (Raju); no VAT is applied or assumed.
//  - cleaningFeeIncludesVat: false. Only if the company is VAT-registered AND this is on, the VAT inside the cleaning fee is separated.
//  - airbnbNetPayoutRule: true. Airbnb: the actual per-booking Airbnb host fee is deducted before commission.
//  - managementOnCleaningFee: false. No management commission on the cleaning fee; the cleaning fee is company income.
//  - statementMonth: "check_out". A stay spanning two months goes in its checkout month.
//  - payoutDueDay: 15. Owners are paid by the 15th of the following month (configurable per company).
export const FINANCE_DEFAULTS = { vatRegistered: false, cleaningFeeIncludesVat: false, airbnbNetPayoutRule: true, statementMonth: "check_out", managementOnCleaningFee: false, payoutDueDay: 15 };
export function normalizeFinanceRules(v) {
  const x = v && typeof v === "object" ? v : {};
  const day = Number(x.payoutDueDay);
  return {
    vatRegistered: x.vatRegistered === true,
    cleaningFeeIncludesVat: x.cleaningFeeIncludesVat === true,
    airbnbNetPayoutRule: x.airbnbNetPayoutRule !== false,
    statementMonth: x.statementMonth === "check_in" ? "check_in" : "check_out",
    managementOnCleaningFee: x.managementOnCleaningFee === true,
    payoutDueDay: Number.isInteger(day) && day >= 1 && day <= 28 ? day : FINANCE_DEFAULTS.payoutDueDay,
  };
}
