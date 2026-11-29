import { Router } from "express";
import { pool } from "@workspace/db";
import { requireAdmin } from "../lib/auth-middleware";
import { redactSecrets } from "../../../../lib/redact.mjs";
import { actorTypeLabel } from "../lib/audit";

const router = Router();

const ACTOR_TYPES = new Set(["staff", "ai_bot", "system", "ai_bot_direct_db"]);
const KINDS = new Set(["change", "view", "login"]);

function asString(v: unknown) {
  return typeof v === "string" ? v.trim() : "";
}

/** YYYY-MM-DD or ISO: date-only values are Dubai day boundaries. */
function parseBound(value: string, end: boolean): Date | null {
  if (!value) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const shift = end ? "T23:59:59.999+04:00" : "T00:00:00.000+04:00";
    const d = new Date(value + shift);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function parseDetails(raw: unknown) {
  if (raw == null || raw === "") return null;
  if (typeof raw === "object") return redactSecrets(raw);
  try { return redactSecrets(JSON.parse(String(raw))); } catch { return { raw: String(raw).slice(0, 500) }; }
}

function entityHref(entity: string, entityId: number, route?: string | null) {
  if (entity === "page" && route) return route;
  if (!entityId) return null;
  switch (entity) {
    case "property":
    case "properties":
    case "property_settings":
    case "property_currency":
    case "property_permit": return `/properties?property=${entityId}`;
    case "reservation":
    case "reservations": return `/reservations/${entityId}`;
    case "owner": return `/owners?owner=${entityId}`;
    case "accounting_transaction": return "/accounting?tab=transactions";
    case "owner_statement":
    case "owner_statements":
    case "owner_statement_refresh":
    case "owner_payout":
    case "owner_payouts":
    case "auto_owner_statements": return "/accounting";
    case "payment":
    case "payments": return "/payments";
    case "deposit":
    case "deposits":
    case "lease":
    case "lease_schedules":
    case "lease_cheques":
    case "bank_balance":
    case "bank_balances": return "/finance-inputs";
    case "session": return null;
    default: return null;
  }
}

router.get("/audit-log", requireAdmin, async (req, res) => {
  try {
    const person = asString(req.query.person);
    const actorType = asString(req.query.actorType);
    const entity = asString(req.query.entity);
    const action = asString(req.query.action);
    const kind = asString(req.query.kind);
    const from = parseBound(asString(req.query.from), false);
    const to = parseBound(asString(req.query.to), true);
    const wantCsv = asString(req.query.format).toLowerCase() === "csv";
    const page = Math.max(1, parseInt(String(req.query.page || "1"), 10) || 1);
    const pageSize = wantCsv
      ? Math.min(10000, Math.max(1, parseInt(String(req.query.pageSize || "5000"), 10) || 5000))
      : Math.min(200, Math.max(1, parseInt(String(req.query.pageSize || "50"), 10) || 50));
    const offset = (page - 1) * pageSize;

    if (actorType && !ACTOR_TYPES.has(actorType)) return res.status(400).json({ error: "Invalid actor type" });
    if (kind && !KINDS.has(kind)) return res.status(400).json({ error: "Invalid kind" });

    const params: any[] = [];
    const add = (v: any) => { params.push(v); return `$${params.length}`; };

    const auditWhere: string[] = ["1=1"];
    const loginWhere: string[] = ["1=1"];

    if (person) {
      const p = add(`%${person}%`);
      auditWhere.push(`(coalesce(user_email,'') ILIKE ${p} OR coalesce(performed_by,'') ILIKE ${p} OR coalesce(user_role,'') ILIKE ${p} OR user_id::text = ${add(person)})`);
      loginWhere.push(`(coalesce(user_email,'') ILIKE ${p} OR coalesce(user_name,'') ILIKE ${p} OR coalesce(user_role,'') ILIKE ${p} OR user_id::text = ${add(person)})`);
    }
    if (actorType) {
      auditWhere.push(`actor_type = ${add(actorType)}`);
      if (actorType !== "staff") loginWhere.push("FALSE");
    }
    if (entity) {
      auditWhere.push(`entity = ${add(entity)}`);
      if (entity !== "session") loginWhere.push("FALSE");
    }
    if (action) {
      auditWhere.push(`action = ${add(action)}`);
      if (action !== "login") loginWhere.push("FALSE");
    }
    if (kind === "login") auditWhere.push("FALSE");
    else if (kind === "view" || kind === "change") {
      auditWhere.push(`kind = ${add(kind)}`);
      loginWhere.push("FALSE");
    }
    if (from) {
      const p = add(from);
      auditWhere.push(`created_at >= ${p}`);
      loginWhere.push(`started_at >= ${p}`);
    }
    if (to) {
      const p = add(to);
      auditWhere.push(`created_at <= ${p}`);
      loginWhere.push(`started_at <= ${p}`);
    }

    const includeLogins = !kind || kind === "login";
    const events = `
      SELECT * FROM (
        SELECT
          'audit-' || id::text AS id,
          created_at AS at,
          action, entity, entity_id AS "entityId", details,
          performed_by AS "performedBy", user_id AS "userId",
          user_email AS "userEmail", user_role AS "userRole",
          actor_type AS "actorType", ip_address AS "ipAddress",
          user_agent AS "userAgent", request_id AS "requestId",
          route, kind
        FROM audit_logs
        WHERE ${auditWhere.join(" AND ")}
        ${includeLogins ? `
        UNION ALL
        SELECT
          'login-' || id::text,
          started_at,
          'login', 'session', id, NULL,
          coalesce(user_email, user_name, 'unknown'),
          user_id, user_email, user_role,
          'staff', ip_address, NULL, NULL,
          '/login', 'login'
        FROM user_sessions
        WHERE ${loginWhere.join(" AND ")}
        ` : ""}
      ) e
    `;

    const countSql = `SELECT count(*)::int AS n FROM (${events}) s`;
    const listSql = `${events} ORDER BY at DESC LIMIT ${add(pageSize)} OFFSET ${add(offset)}`;
    const [countRes, listRes] = await Promise.all([
      pool.query(countSql, params.slice(0, params.length - 2)),
      pool.query(listSql, params),
    ]);
    // count query was built before pageSize/offset were pushed, so its params are all but last two — yes.

    const total = countRes.rows[0]?.n ?? 0;
    const rows = listRes.rows.map((row: any) => {
      const details = parseDetails(row.details);
      return {
        id: row.id,
        createdAt: new Date(row.at).toISOString(),
        action: row.action,
        entity: row.entity,
        entityId: row.entityId,
        details,
        performedBy: row.performedBy,
        userId: row.userId,
        userEmail: row.userEmail,
        userRole: row.userRole,
        actorType: row.actorType,
        actorLabel: actorTypeLabel(row.actorType),
        ipAddress: row.ipAddress,
        userAgent: row.userAgent,
        requestId: row.requestId,
        route: row.route,
        kind: row.kind,
        href: entityHref(row.entity, Number(row.entityId || 0), row.route),
      };
    });

    if (wantCsv) {
      const headers = ["time_utc","time_dubai","who","actor_type","action","entity","entity_id","kind","route","ip","request_id","details"];
      const escape = (v: any) => {
        const s = v == null ? "" : String(v);
        return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
      };
      const lines = [headers.join(",")];
      for (const r of rows) {
        const dubai = new Date(r.createdAt).toLocaleString("en-GB", { timeZone: "Asia/Dubai", hour12: false });
        lines.push([
          r.createdAt, dubai, r.userEmail || r.performedBy, r.actorLabel,
          r.action, r.entity, r.entityId, r.kind, r.route || "", r.ipAddress || "",
          r.requestId || "", r.details ? JSON.stringify(r.details) : "",
        ].map(escape).join(","));
      }
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", "attachment; filename=\"activity-log.csv\"");
      return res.send(lines.join("\n"));
    }

    res.json({ total, page, pageSize, rows });
  } catch (err) {
    console.error("Error fetching audit logs:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
