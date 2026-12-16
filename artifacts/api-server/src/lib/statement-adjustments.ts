import { sql } from "drizzle-orm";

// Statement adjustments (migration 0035). Clifford, 16 Dec 2026: a late booking or a change in a closed (sent/paid)
// statement month is not rejected; the difference to the owner is a clear adjustment line in the next open statement.
type Tx = { execute: (q: any) => Promise<any> };
const rows = (r: any): any[] => (Array.isArray(r) ? r : r?.rows ?? []);
const cents = (v: unknown) => Math.round(Number(v || 0) * 100);
const addMonth = (m: string, n: number) => { const [y, k] = m.split("-").map(Number); const d = new Date(Date.UTC(y, k - 1 + n, 1)); return d.toISOString().slice(0, 7); };

/** What a booking gives the owner on a statement: its owner amount, unless cancelled/blocked or not verified. */
export function ownerContribution(b: any): number {
  if (!b || ["cancelled", "blocked"].includes(b.status) || b.financeMode !== "inclusive-v1" || b.ownerAmount == null) return 0;
  return cents(b.ownerAmount);
}

/** Published (sent/paid) statement for property + month, with the owner amount it recorded for each booking. */
export async function publishedFor(tx: Tx, propertyId: number, month: string) {
  const [st] = rows(await tx.execute(sql`select id, status, month, booking_details from owner_statements where property_id = ${propertyId} and month = ${month} and status <> 'draft' order by id limit 1`));
  if (!st) return null;
  let details: any[] = [];
  try { details = JSON.parse(st.booking_details || "[]"); } catch { details = []; }
  return { id: st.id, status: st.status, month: st.month, details };
}

export function recordedContribution(pub: { details: any[] } | null, reservationId: number): number {
  const d = pub?.details.find(x => Number(x.id) === Number(reservationId));
  return d ? ownerContribution({ ...d, financeMode: "inclusive-v1", status: d.status ?? "confirmed" }) : 0;
}

/** Sum of adjustments already recorded for this booking and source month (so a second change only books the new difference). */
async function alreadyAdjusted(tx: Tx, reservationId: number, sourceMonth: string) {
  const [r] = rows(await tx.execute(sql`select coalesce(sum(amount),0) s from statement_adjustments where reservation_id = ${reservationId} and source_month = ${sourceMonth}`));
  return cents(r?.s);
}

/** First month after the source month whose statement for this property is not sent/paid. */
export async function nextOpenMonth(tx: Tx, propertyId: number, sourceMonth: string) {
  let m = sourceMonth;
  for (let i = 0; i < 36; i++) {
    m = addMonth(m, 1);
    const [st] = rows(await tx.execute(sql`select status from owner_statements where property_id = ${propertyId} and month = ${m} and status <> 'draft' limit 1`));
    if (!st) return m;
  }
  return addMonth(sourceMonth, 1);
}

export async function recordAdjustment(tx: Tx, a: { propertyId: number; reservationId: number | null; sourceMonth: string; kind: string; amountCents: number; currency: string; description: string; createdBy?: string | null }) {
  if (!a.amountCents) return null;
  const target = await nextOpenMonth(tx, a.propertyId, a.sourceMonth);
  const [row] = rows(await tx.execute(sql`insert into statement_adjustments (property_id, reservation_id, source_month, target_month, kind, amount, currency, description, created_by)
    values (${a.propertyId}, ${a.reservationId}, ${a.sourceMonth}, ${target}, ${a.kind}, ${(a.amountCents / 100).toFixed(2)}, ${a.currency}, ${a.description}, ${a.createdBy ?? null}) returning *`));
  return row;
}

/**
 * After a booking is saved: if its statement month (before or after the change) is published, record the difference
 * between what the booking now gives the owner for that closed month and what the published statement recorded.
 */
export async function adjustForClosedMonths(tx: Tx, before: any | undefined, after: any, statementMonth: string, createdBy?: string | null) {
  const monthOf = (b: any) => String((statementMonth === "check_in" ? b.checkIn : b.checkOut) ?? "").slice(0, 7);
  const months = new Set<string>();
  if (after?.id && monthOf(after)) months.add(monthOf(after));
  if (before && monthOf(before)) months.add(monthOf(before));
  const out: any[] = [];
  for (const m of months) {
    for (const propertyId of new Set([Number(after.propertyId), ...(before ? [Number(before.propertyId)] : [])])) {
      const pub = await publishedFor(tx, propertyId, m);
      if (!pub) continue;
      const inAfter = Number(after.propertyId) === propertyId && monthOf(after) === m ? ownerContribution(after) : 0;
      const recorded = recordedContribution(pub, after.id);
      const prior = await alreadyAdjusted(tx, after.id, m);
      const diff = inAfter - recorded - prior;
      if (!diff) continue;
      const kind = !before ? "late_booking" : ["cancelled"].includes(after.status) ? "cancellation" : recorded === 0 && inAfter > 0 ? "late_booking" : "change";
      const label = kind === "late_booking" ? "Late booking" : kind === "cancellation" ? "Cancellation" : "Booking change";
      const row = await recordAdjustment(tx, { propertyId, reservationId: after.id, sourceMonth: m, kind, amountCents: diff, currency: after.currency || "AED",
        description: `${label} #${after.id} ${after.guestName ?? ""} (${after.checkIn} to ${after.checkOut}) after the ${m} statement was ${pub.status === "paid" ? "paid" : "sent"}`.replace(/\s+/g, " "), createdBy });
      if (row) out.push(row);
    }
  }
  return out;
}

/** Adjustments that belong on this property/month statement: targeted here, or still unapplied from earlier targets. */
export async function adjustmentsForStatement(tx: Tx, propertyId: number, month: string, statementId: number | null) {
  return rows(await tx.execute(sql`select * from statement_adjustments where property_id = ${propertyId}
    and (target_month = ${month} or (target_month < ${month} and applied_statement_id is null) or applied_statement_id = ${statementId ?? -1})
    order by source_month, id`));
}
