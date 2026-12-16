import { loadFinanceRules } from "../lib/finance-rules";
import { normalizeFinanceRules } from "../../../../lib/finance-rules.mjs";
import { insertAuditLog } from "../lib/audit";
// Attention board, booking lifecycle, owner balances and a rules-based daily brief (audit build, Dec 2026).
// Everything here is read-only and computed from live records; nothing is sent and nothing is changed.
// "owner" on an item = who is responsible; "due" = the deadline; "approval" says whether acting on it may be automated.
import { Router } from "express";
import { db, reservationsTable, propertiesTable, cleaningTasksTable, maintenanceTicketsTable, ownerStatementsTable, ownerPayoutsTable, ownersTable, staffTable, propertyPermitsTable, accountingTransactionsTable, appSettingsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { guestIdComplete } from "../../../../lib/guest-id.mjs";
import { bookingCurrency } from "../../../../lib/booking-currency.mjs";
import { registrationStatus, isDubai } from "../../../../lib/compliance.mjs";
import { dubaiToday, addDays, addMonths } from "../lib/dubai-date";

const router = Router();
const FINANCE_ROLES = ["admin", "super_admin", "manager", "accountant"];
const days = (a: string, b: string) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 864e5);
const cents = (v: unknown) => Math.round(Number(v || 0) * 100);
const DONE_CLEAN = ["completed", "approved", "cancelled"];
const DONE_MAINT = ["resolved", "completed", "cancelled"];

export type Item = { id: string; section: "today" | "overdue" | "upcoming" | "finance" | "data"; type: string; title: string; detail: string; owner: string; due: string | null; overdueDays: number; urgency: "high" | "medium" | "low"; href: string; approval: "automatic" | "human" };

async function settings() {
  const [row] = await db.select().from(appSettingsTable).where(eq(appSettingsTable.key, "attention"));
  const v: any = row?.value ?? {};
  // ASSUMPTIONS (no agreed source found): owners are paid by the 15th of the month after the statement month;
  // statements are prepared by the 6th (agreed: automatic statements on the 6th); maintenance is overdue after 3 days.
  return { payoutDueDay: (await loadFinanceRules()).payoutDueDay, statementDay: Number(v.statementDay) || 6, maintenanceSlaDays: Number(v.maintenanceSlaDays) || 3, staleCleanDays: Number(v.staleCleanDays) || 30 };
}

export async function loadAll() {
  const [bookings, properties, cleaning, maintenance, statements, payouts, owners, staff, permits, txs] = await Promise.all([
    db.select().from(reservationsTable), db.select().from(propertiesTable), db.select().from(cleaningTasksTable), db.select().from(maintenanceTicketsTable),
    db.select().from(ownerStatementsTable), db.select().from(ownerPayoutsTable), db.select().from(ownersTable), db.select().from(staffTable), db.select().from(propertyPermitsTable),
    db.select({ id: accountingTransactionsTable.id, cleaningTaskId: accountingTransactionsTable.cleaningTaskId, reference: accountingTransactionsTable.reference }).from(accountingTransactionsTable),
  ]);
  return { bookings, properties, cleaning, maintenance, statements, payouts, owners, staff, permits, txs };
}

export function buildBoard(all: Awaited<ReturnType<typeof loadAll>>, role: string, today: string, cfg: Awaited<ReturnType<typeof settings>>, fin: ReturnType<typeof normalizeFinanceRules> = normalizeFinanceRules({})) {
  const { bookings, properties, cleaning, maintenance, statements, payouts, owners, staff, permits } = all;
  const prop = (id: number) => properties.find(p => p.id === id);
  const pname = (id: number) => { const p = prop(id); return p ? p.name + (p.unitNumber ? " · " + p.unitNumber : "") : "Property #" + id; };
  const staffName = (id: number | null) => (id && staff.find(s => s.id === id)?.name) || null;
  const finance = FINANCE_ROLES.includes(role);
  const items: Item[] = [];
  const live = bookings.filter(b => !["cancelled", "blocked"].includes(String(b.status)));
  const activeProps = properties.filter(p => p.status !== "archived");
  // ---- arrivals / departures / turnovers
  for (const b of live) {
    const label = b.guestName + " · " + pname(b.propertyId);
    if (b.checkIn === today) {
      const missing = [!guestIdComplete(b) ? "guest ID" : "", isDubai(prop(b.propertyId)) && registrationStatus(b, prop(b.propertyId)) === "pending" ? "DTCM registration" : ""].filter(Boolean);
      items.push({ id: "arr-" + b.id, section: "today", type: "Arrival today", title: label, detail: missing.length ? "Still missing: " + missing.join(", ") : "Ready for arrival", owner: "Reservations", due: today, overdueDays: 0, urgency: missing.length ? "high" : "medium", href: "/reservations/" + b.id, approval: "human" });
    }
    if (b.checkOut === today) items.push({ id: "dep-" + b.id, section: "today", type: "Departure today", title: label, detail: "Confirm checkout, then the clean", owner: "Operations", due: today, overdueDays: 0, urgency: "medium", href: "/reservations/" + b.id, approval: "human" });
    // Upcoming arrivals (next 3 days) missing ID or DTCM registration. Airbnb guests are ID-verified by Airbnb.
    if (b.checkIn > today && b.checkIn <= addDays(today, 3)) {
      if (!guestIdComplete(b)) items.push({ id: "id-" + b.id, section: "upcoming", type: "Guest ID missing", title: label, detail: "Arrives " + b.checkIn, owner: "Reservations", due: addDays(b.checkIn, -1), overdueDays: 0, urgency: "medium", href: "/reservations/" + b.id, approval: "human" });
      if (isDubai(prop(b.propertyId)) && registrationStatus(b, prop(b.propertyId)) === "pending") items.push({ id: "dtcm-" + b.id, section: "upcoming", type: "DTCM registration pending", title: label, detail: "Register with DTCM before " + b.checkIn + " (not urgent for Airbnb stays)", owner: "Reservations", due: b.checkIn, overdueDays: 0, urgency: "low", href: "/reservations/" + b.id, approval: "human" });
    }
    // Stay ended but the guest still owes money.
    if (finance && Number(b.balanceDue) > 0 && b.checkOut < today) {
      const od = days(b.checkOut, today);
      items.push({ id: "unpaid-" + b.id, section: "overdue", type: "Unpaid after checkout", title: label, detail: bookingCurrency(b, prop(b.propertyId)) + " " + Number(b.balanceDue).toFixed(2) + " still owed (checked out " + b.checkOut + ")", owner: "Finance", due: b.checkOut, overdueDays: od, urgency: od > 14 ? "high" : "medium", href: "/reservations/" + b.id, approval: "human" });
    }
    // Upcoming checkout with no active clean booked.
    if (b.checkOut >= today && b.checkOut <= addDays(today, 7) && !cleaning.some(t => t.reservationId === b.id && t.status !== "cancelled"))
      items.push({ id: "noclean-" + b.id, section: "upcoming", type: "No clean booked", title: label, detail: "Checkout " + b.checkOut + " has no cleaning task", owner: "Operations", due: b.checkOut, overdueDays: 0, urgency: b.checkOut <= addDays(today, 1) ? "high" : "medium", href: "/cleaning", approval: "automatic" });
  }
  // ---- cleaning
  let stale = 0;
  for (const t of cleaning.filter(t => !DONE_CLEAN.includes(String(t.status)))) {
    const who = staffName(t.assignedToId);
    const d = String(t.scheduledDate);
    const arrivalSameDay = live.find(b => b.propertyId === t.propertyId && b.checkIn === d);
    if (d < today) {
      const od = days(d, today);
      if (od > cfg.staleCleanDays) { stale++; continue; }
      items.push({ id: "clean-" + t.id, section: "overdue", type: "Clean missed", title: pname(t.propertyId), detail: "Was due " + d + (who ? " (" + who + ")" : " (nobody assigned)") + " and is still " + t.status, owner: who || "Operations", due: d, overdueDays: od, urgency: "high", href: "/cleaning", approval: "human" });
    } else if (d === today) {
      items.push({ id: "clean-" + t.id, section: "today", type: arrivalSameDay ? "Turnover today" : "Clean due today", title: pname(t.propertyId), detail: (arrivalSameDay ? "Next guest arrives today. " : "") + (who ? "Assigned to " + who : "Nobody assigned"), owner: who || "Operations", due: d, overdueDays: 0, urgency: arrivalSameDay || !who ? "high" : "medium", href: "/cleaning", approval: "human" });
    } else if (!who && d <= addDays(today, 7)) {
      items.push({ id: "clean-" + t.id, section: "upcoming", type: "Clean unassigned", title: pname(t.propertyId), detail: "Due " + d + ": assign a cleaner", owner: "Operations", due: addDays(d, -1), overdueDays: 0, urgency: d <= addDays(today, 1) ? "high" : "medium", href: "/cleaning", approval: "human" });
    }
  }
  if (stale) items.push({ id: "clean-stale", section: "data", type: "Old cleans never closed", title: stale + " cleaning task" + (stale === 1 ? "" : "s") + " older than " + cfg.staleCleanDays + " days", detail: "Mark them completed or cancelled so the board shows only real work", owner: "Operations", due: null, overdueDays: 0, urgency: "low", href: "/cleaning", approval: "human" });
  // ---- maintenance
  for (const t of maintenance.filter(t => !DONE_MAINT.includes(String(t.status)))) {
    const opened = new Date(t.createdAt as any).toISOString().slice(0, 10);
    const due = addDays(opened, t.priority === "emergency" ? 0 : t.priority === "high" ? 1 : cfg.maintenanceSlaDays);
    const od = due < today ? days(due, today) : 0;
    const who = staffName(t.assignedToId);
    items.push({ id: "maint-" + t.id, section: od ? "overdue" : "upcoming", type: t.status === "awaiting_approval" ? "Repair awaiting owner approval" : od ? "Repair overdue" : "Repair open", title: pname(t.propertyId), detail: t.issue + (who ? " · " + who : " · nobody assigned"), owner: who || "Operations", due, overdueDays: od, urgency: t.priority === "emergency" || od > 3 ? "high" : "medium", href: "/maintenance", approval: "human" });
  }
  // ---- owner money
  if (finance) {
    for (const s of statements.filter(s => s.status === "sent")) {
      const paid = payouts.filter(p => p.statementId === s.id).reduce((n, p) => n + cents(p.amount), 0);
      const left = cents(s.ownerPayout) - paid;
      if (left <= 0) continue;
      const due = addMonths(String(s.month), 1) + "-" + String(cfg.payoutDueDay).padStart(2, "0");
      const od = due < today ? days(due, today) : 0;
      const owner = owners.find(o => o.id === s.ownerId);
      items.push({ id: "payout-" + s.id, section: od ? "overdue" : "finance", type: od ? "Owner payout overdue" : "Owner payout due", title: (owner?.name || "Owner") + " · " + pname(s.propertyId), detail: (s.currency || "AED") + " " + (left / 100).toFixed(2) + " left to pay for " + s.month, owner: "Finance", due, overdueDays: od, urgency: od ? "high" : due <= addDays(today, 5) ? "medium" : "low", href: "/accounting", approval: "human" });
    }
    // Last month's statements not yet prepared/sent after the statement day.
    const lastMonth = addMonths(today.slice(0, 7), -1);
    const stDue = today.slice(0, 7) + "-" + String(cfg.statementDay).padStart(2, "0");
    for (const p of activeProps.filter(p => p.ownerId)) {
      const had = live.some(b => b.propertyId === p.id && String(fin.statementMonth === "check_out" ? b.checkOut : b.checkIn).slice(0, 7) === lastMonth);
      if (!had) continue;
      const st = statements.find(s => s.propertyId === p.id && s.month === lastMonth);
      if (!st || st.status === "draft") {
        const od = stDue < today ? days(stDue, today) : 0;
        items.push({ id: "stmt-" + p.id + "-" + lastMonth, section: od ? "overdue" : "finance", type: st ? "Statement not sent" : "Statement not prepared", title: pname(p.id), detail: "Owner statement for " + lastMonth + (st ? " is still a draft" : " has not been generated"), owner: "Finance", due: stDue, overdueDays: od, urgency: od > 7 ? "high" : "medium", href: "/accounting", approval: "human" });
      }
    }
    const missingAmounts = live.filter(b => b.checkOut >= addDays(today, -60) && b.checkOut <= addDays(today, 30) && (b.grossAmount == null || Number(b.grossAmount) <= 0) && b.platform !== "airbnb");
    if (missingAmounts.length) items.push({ id: "amounts", section: "data", type: "Booking amounts missing", title: missingAmounts.length + " booking" + (missingAmounts.length === 1 ? "" : "s") + " without a guest total", detail: "Owner statements can't be exact until these have amounts", owner: "Finance", due: null, overdueDays: 0, urgency: "medium", href: "/verify-bookings", approval: "human" });
  }
  // ---- documents / setup gaps
  if (finance || role === "manager") {
    for (const p of activeProps) {
      const pm = permits.find(x => x.propertyId === p.id);
      if (isDubai(p) && !pm?.dtcmPermitNumber) items.push({ id: "permit-" + p.id, section: "data", type: "DTCM permit missing", title: pname(p.id), detail: "No DTCM holiday-home permit number on file", owner: "Admin", due: null, overdueDays: 0, urgency: "low", href: "/compliance", approval: "human" });
      else if (pm?.permitExpiryDate && String(pm.permitExpiryDate) < today) items.push({ id: "permitexp-" + p.id, section: "overdue", type: "DTCM permit expired", title: pname(p.id), detail: "Expired " + pm.permitExpiryDate, owner: "Admin", due: String(pm.permitExpiryDate), overdueDays: days(String(pm.permitExpiryDate), today), urgency: "high", href: "/compliance", approval: "human" });
      else if (pm?.permitExpiryDate && String(pm.permitExpiryDate) <= addDays(today, 30)) items.push({ id: "permitexp-" + p.id, section: "upcoming", type: "DTCM permit expiring", title: pname(p.id), detail: "Expires " + pm.permitExpiryDate, owner: "Admin", due: String(pm.permitExpiryDate), overdueDays: 0, urgency: "medium", href: "/compliance", approval: "human" });
      if (pm?.ejariExpiryDate && String(pm.ejariExpiryDate) < today) items.push({ id: "ejari-" + p.id, section: "overdue", type: "Ejari expired", title: pname(p.id), detail: "Expired " + pm.ejariExpiryDate, owner: "Admin", due: String(pm.ejariExpiryDate), overdueDays: days(String(pm.ejariExpiryDate), today), urgency: "medium", href: "/compliance", approval: "human" });
      if (p.ownerId) { const o = owners.find(o => o.id === p.ownerId); if (o && !o.email) items.push({ id: "owneremail-" + o.id + "-" + p.id, section: "data", type: "Owner email missing", title: o.name, detail: "Statements can't be emailed to this owner", owner: "Admin", due: null, overdueDays: 0, urgency: "low", href: "/owners", approval: "human" }); }
    }
  }
  const rank = { high: 0, medium: 1, low: 2 } as const;
  items.sort((a, b) => rank[a.urgency] - rank[b.urgency] || b.overdueDays - a.overdueDays || String(a.due ?? "9").localeCompare(String(b.due ?? "9")));
  return items;
}

router.get("/task-centre/today", async (_req, res) => {
  const today = dubaiToday(), cfg = await settings(), fin = await loadFinanceRules(), all = await loadAll();
  const role = res.locals.user?.role;
  const items = buildBoard(all, role, today, cfg, fin);
  const count = (s: string) => items.filter(i => i.section === s).length;
  res.json({ today, generatedAt: new Date().toISOString(), assumptions: { payoutDueDay: cfg.payoutDueDay, statementDay: cfg.statementDay, maintenanceSlaDays: cfg.maintenanceSlaDays }, counts: { high: items.filter(i => i.urgency === "high").length, today: count("today"), overdue: count("overdue"), upcoming: count("upcoming"), finance: count("finance"), data: count("data") }, items });
});

router.get("/task-centre/owner-balances", async (_req, res) => {
  if (!FINANCE_ROLES.includes(res.locals.user?.role)) return res.status(403).json({ error: "Finance roles only" });
  const today = dubaiToday(), cfg = await settings(), fin = await loadFinanceRules();
  const [statements, payouts, owners, properties] = await Promise.all([db.select().from(ownerStatementsTable), db.select().from(ownerPayoutsTable), db.select().from(ownersTable), db.select().from(propertiesTable)]);
  const rows: any[] = [];
  for (const o of owners) {
    const mine = statements.filter(s => s.ownerId === o.id && s.status !== "draft");
    if (!mine.length) continue;
    const byCur = new Map<string, { statements: number; owed: number; paid: number; outstanding: number; oldestDue: string | null; overdueDays: number }>();
    for (const s of mine) {
      const c = s.currency || "AED";
      const g = byCur.get(c) ?? { statements: 0, owed: 0, paid: 0, outstanding: 0, oldestDue: null, overdueDays: 0 };
      const paid = payouts.filter(p => p.statementId === s.id).reduce((n, p) => n + cents(p.amount), 0);
      const owed = Math.max(cents(s.ownerPayout), 0);
      g.statements++; g.owed += owed; g.paid += paid;
      const left = s.status === "paid" ? 0 : Math.max(owed - paid, 0);
      g.outstanding += left;
      if (left > 0) { const due = addMonths(String(s.month), 1) + "-" + String(cfg.payoutDueDay).padStart(2, "0"); if (!g.oldestDue || due < g.oldestDue) g.oldestDue = due; }
      byCur.set(c, g);
    }
    for (const [currency, g] of byCur) rows.push({ ownerId: o.id, owner: o.name, properties: properties.filter(p => p.ownerId === o.id).map(p => p.name), currency, statements: g.statements, owed: g.owed / 100, paid: g.paid / 100, outstanding: g.outstanding / 100, oldestDue: g.oldestDue, overdueDays: g.oldestDue && g.oldestDue < today ? days(g.oldestDue, today) : 0 });
  }
  rows.sort((a, b) => b.overdueDays - a.overdueDays || b.outstanding - a.outstanding);
  res.json({ today, payoutDueDay: cfg.payoutDueDay, note: "Draft statements are not counted; only statements sent to the owner create a balance.", rows });
});

// Rules-based brief: no AI service is called. It says plainly what it could not check.
router.get("/task-centre/brief", async (_req, res) => {
  const today = dubaiToday(), cfg = await settings(), fin = await loadFinanceRules(), all = await loadAll();
  const role = res.locals.user?.role;
  const items = buildBoard(all, role, today, cfg, fin);
  const n = (f: (i: Item) => boolean) => items.filter(f).length;
  const lines: string[] = [];
  lines.push("Today " + today + ": " + n(i => i.type === "Arrival today") + " arrivals, " + n(i => i.type === "Departure today") + " departures, " + n(i => i.type === "Turnover today" || i.type === "Clean due today") + " cleans due.");
  const over = items.filter(i => i.section === "overdue");
  if (over.length) lines.push(over.length + " overdue item" + (over.length === 1 ? "" : "s") + ": " + [...new Set(over.map(i => i.type))].map(t => over.filter(i => i.type === t).length + " × " + t.toLowerCase()).join(", ") + ".");
  else lines.push("Nothing is overdue.");
  const top = items.filter(i => i.urgency === "high").slice(0, 5).map(i => "• " + i.type + ": " + i.title + " — " + i.detail + " (owner: " + i.owner + (i.due ? ", due " + i.due : "") + ")");
  const gaps: string[] = [];
  if (!FINANCE_ROLES.includes(role)) gaps.push("Money items are hidden for your role.");
  gaps.push("Guest messages are not tracked as sent, because outgoing messages are switched off.");
  gaps.push("Channel bookings come from iCal: guest totals for Booking.com/direct stays must be typed in; Airbnb totals come from the earnings import.");
  res.json({ today, kind: "rules", aiUsed: false, text: lines.join("\n"), top, cannotCheck: gaps });
});

// Booking lifecycle: where one booking stands from confirmation to owner payout.
router.get("/reservations/:id/lifecycle", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "Invalid id" });
  const today = dubaiToday(), fin = await loadFinanceRules(), all = await loadAll();
  const b = all.bookings.find(x => x.id === id);
  if (!b) return res.status(404).json({ error: "Not found" });
  const p = all.properties.find(x => x.id === b.propertyId);
  const role = res.locals.user?.role, finance = FINANCE_ROLES.includes(role);
  const cleans = all.cleaning.filter(t => t.reservationId === id && t.status !== "cancelled");
  const clean = cleans[0];
  const month = String(fin.statementMonth === "check_out" ? b.checkOut : b.checkIn).slice(0, 7);
  const st = all.statements.find(s => s.propertyId === b.propertyId && s.month === month);
  const paidOut = st ? all.payouts.filter(x => x.statementId === st.id).reduce((n, x) => n + cents(x.amount), 0) : 0;
  const cancelled = b.status === "cancelled";
  type Step = { key: string; label: string; state: "done" | "pending" | "overdue" | "not_needed" | "hidden"; detail: string; owner: string };
  const S: Step[] = [];
  const step = (key: string, label: string, state: Step["state"], detail: string, owner: string) => S.push({ key, label, state, detail, owner });
  step("booked", "Booking confirmed", cancelled ? "not_needed" : "done", cancelled ? "Cancelled" : (b.platform + " booking, " + b.checkIn + " → " + b.checkOut), "Reservations");
  if (finance) {
    step("amounts", "Guest total recorded", b.grossAmount != null && Number(b.grossAmount) > 0 ? "done" : b.platform === "airbnb" ? "pending" : "overdue", b.grossAmount != null ? bookingCurrency(b, p) + " " + Number(b.grossAmount).toFixed(2) : "No guest total yet", "Finance");
    step("paid", "Guest paid", Number(b.balanceDue) <= 0 ? "done" : b.checkOut < today ? "overdue" : "pending", Number(b.balanceDue) > 0 ? bookingCurrency(b, p) + " " + Number(b.balanceDue).toFixed(2) + " outstanding" : "Paid in full or collected by the channel", "Finance");
  }
  step("id", "Guest ID", guestIdComplete(b) ? "done" : b.checkIn <= today ? "overdue" : "pending", guestIdComplete(b) ? (b.idCollected ? "ID collected" : "Verified by Airbnb") : "ID not collected", "Reservations");
  if (isDubai(p)) { const r = registrationStatus(b, p); step("dtcm", "DTCM guest registration", r === "registered" || r === "not_required" ? "done" : r === "pending" && b.checkIn <= today ? "overdue" : "pending", "Status: " + r, "Reservations"); }
  step("message", "Arrival message", "pending", "Drafts only; outgoing messages are switched off, so sending is not tracked", "Reservations");
  step("clean_booked", "Checkout clean booked and assigned", clean ? (clean.assignedToId ? "done" : "pending") : (cancelled ? "not_needed" : "overdue"), clean ? ("Clean " + clean.scheduledDate + (clean.assignedToId ? " · " + (all.staff.find(s => s.id === clean.assignedToId)?.name || "assigned") : " · nobody assigned")) : "No cleaning task", "Operations");
  step("checkin", "Guest arrived", ["checked_in", "checked_out"].includes(String(b.status)) || (b.checkIn <= today && !cancelled) ? "done" : "pending", "Status: " + b.status, "Reservations");
  step("checkout", "Guest departed", b.status === "checked_out" || (b.checkOut <= today && !cancelled) ? "done" : "pending", "Checkout " + b.checkOut, "Operations");
  step("clean_done", "Clean completed", clean && ["completed", "approved"].includes(String(clean.status)) ? "done" : clean && String(clean.scheduledDate) < today ? "overdue" : cancelled ? "not_needed" : "pending", clean ? "Clean is " + clean.status : "—", "Operations");
  if (finance) {
    const posted = clean && all.txs.some(t => t.cleaningTaskId === clean.id || String(t.reference || "") === "cleaning:" + clean.id);
    step("clean_cost", "Cleaning cost posted", posted ? "done" : clean && ["completed", "approved"].includes(String(clean.status)) ? "overdue" : "pending", posted ? "Company expense recorded" : "Posted when the clean is completed", "Finance");
    step("statement", "In owner statement", !p?.ownerId ? "not_needed" : st && st.status !== "draft" ? "done" : month < today.slice(0, 7) ? "overdue" : "pending", !p?.ownerId ? "No owner statement for this property" : st ? "Statement " + month + " is " + st.status : "Statement " + month + " not generated yet", "Finance");
    step("payout", "Owner paid", !p?.ownerId ? "not_needed" : st?.status === "paid" ? "done" : st && st.status === "sent" ? "pending" : "pending", st ? (st.currency || "AED") + " " + (paidOut / 100).toFixed(2) + " paid of " + Number(st.ownerPayout).toFixed(2) : "—", "Finance");
  }
  const next = S.find(s => s.state === "overdue") || S.find(s => s.state === "pending");
  res.json({ reservationId: id, steps: S, next: next ? next.label : null, complete: !next });
});

export default router;

// Company finance rules (lib/finance-rules.mjs): view, and change by admin / super admin / accountant.
router.get("/accounting/finance-rules", async (req, res) => {
  const role = String(res.locals.user?.role ?? "");
  if (!["admin", "super_admin", "manager", "accountant"].includes(role)) return res.status(403).json({ error: "Finance roles only" });
  res.json(await loadFinanceRules());
});
router.put("/accounting/finance-rules", async (req, res) => {
  const role = String(res.locals.user?.role ?? "");
  if (!["admin", "super_admin", "accountant"].includes(role)) return res.status(403).json({ error: "Only admin or accountant can change finance rules" });
  const body = req.body ?? {};
  const allowed = ["vatRegistered", "cleaningFeeIncludesVat", "airbnbNetPayoutRule", "statementMonth", "managementOnCleaningFee", "payoutDueDay"];
  const bad = Object.keys(body).filter(k => !allowed.includes(k));
  if (bad.length) return res.status(400).json({ error: "Unknown rule: " + bad.join(", ") });
  if (body.statementMonth !== undefined && !["check_in", "check_out"].includes(body.statementMonth)) return res.status(400).json({ error: "statementMonth must be check_in or check_out" });
  if (body.payoutDueDay !== undefined && !(Number.isInteger(Number(body.payoutDueDay)) && Number(body.payoutDueDay) >= 1 && Number(body.payoutDueDay) <= 28)) return res.status(400).json({ error: "payoutDueDay must be a day from 1 to 28" });
  const before = await loadFinanceRules();
  const next = normalizeFinanceRules({ ...before, ...body, ...(body.payoutDueDay !== undefined ? { payoutDueDay: Number(body.payoutDueDay) } : {}) });
  const [ex] = await db.select().from(appSettingsTable).where(eq(appSettingsTable.key, "finance"));
  if (ex) await db.update(appSettingsTable).set({ value: next, updatedAt: new Date() }).where(eq(appSettingsTable.key, "finance"));
  else await db.insert(appSettingsTable).values({ key: "finance", value: next });
  await insertAuditLog({ action: "update", entity: "finance_rules", entityId: 0, details: { before, after: next }, performedBy: req.headers["x-user-id"] as string });
  res.json({ ...next, note: "Bookings keep their saved split until they are saved again or recalculated; draft statements follow the rules on their next refresh." });
});
