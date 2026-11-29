import type { Request, Response, NextFunction } from "express";
import { db, auditLogsTable } from "@workspace/db";
import { and, eq, gte, lt } from "drizzle-orm";
import { insertAuditLog } from "./audit";
import { getAuditContext } from "./audit-context";

const FINANCE_GET = [
  /^\/reports(?:\/|$)/,
  /^\/accounting(?:\/|$)/,
  /^\/finance-inputs(?:\/|$)/,
  /^\/payout-check(?:\/|$)/,
  /^\/owner-history(?:\/|$)/,
  /^\/payments(?:\/|$)/,
];

function isFinanceGet(req: Request) {
  if (req.method !== "GET") return false;
  const path = req.path || "";
  return FINANCE_GET.some(re => re.test(path));
}

function viewRoute(path: string) {
  return path.replace(/\/\d+/g, "/:id");
}

const SAFE_QUERY = new Set(["tab", "month", "year", "period", "currency", "propertyId", "ownerId", "status"]);

function safeQuery(req: Request) {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(req.query || {})) {
    if (!SAFE_QUERY.has(k) || v == null) continue;
    const s = Array.isArray(v) ? v[0] : v;
    if (typeof s === "string" && s.length <= 80) out[k] = s;
  }
  return out;
}

/** One audit row per user, finance route and calendar minute, only after a successful GET. */
export function financeViewLog(req: Request, res: Response, next: NextFunction) {
  if (!isFinanceGet(req)) return next();
  res.on("finish", () => {
    if (res.statusCode >= 400) return;
    const ctx = getAuditContext();
    const userId = ctx?.user?.id;
    const route = viewRoute(req.path || "/");
    if (!userId) return;
    const start = new Date();
    start.setSeconds(0, 0);
    const end = new Date(start.getTime() + 60_000);
    void (async () => {
      try {
        const existing = await db.select({ id: auditLogsTable.id }).from(auditLogsTable).where(and(
          eq(auditLogsTable.kind, "view"),
          eq(auditLogsTable.userId, userId),
          eq(auditLogsTable.route, route),
          gte(auditLogsTable.createdAt, start),
          lt(auditLogsTable.createdAt, end),
        )).limit(1);
        if (existing.length) return;
        await insertAuditLog({
          action: "view",
          entity: "page",
          entityId: 0,
          kind: "view",
          route,
          details: { route, query: safeQuery(req) },
        });
      } catch (err) {
        console.error("Failed to log finance page view:", err);
      }
    })();
  });
  next();
}
