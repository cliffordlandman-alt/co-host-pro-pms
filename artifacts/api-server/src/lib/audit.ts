import { db, auditLogsTable } from "@workspace/db";
import { redactSecrets } from "../../../../lib/redact.mjs";
import { getAuditContext } from "./audit-context";

export type AuditAction = "create" | "update" | "delete" | "patch" | "archive" | "restore" | "view" | "login";
export type ActorType = "staff" | "ai_bot" | "system" | "ai_bot_direct_db";
export type AuditKind = "change" | "view" | "login";

const SYSTEM_TAGS = new Set([
  "system", "ical-setup", "ical-sync", "ical", "cron", "scheduler",
  "auto-statements", "auto_statements",
]);

export function classifyActor(performedBy: string | null | undefined): ActorType {
  const v = (performedBy || "").trim();
  if (!v) return "system";
  const lower = v.toLowerCase();
  if (SYSTEM_TAGS.has(lower) || /^(system|auto|cron):/.test(lower)) return "system";
  if (/^[^@\s]+@[^@\s]+$/.test(v) || /^\d+$/.test(v)) return "staff";
  return "ai_bot";
}

export function actorTypeLabel(type: string | null | undefined): string {
  switch (type) {
    case "staff": return "Staff";
    case "ai_bot": return "AI bot";
    case "system": return "System";
    case "ai_bot_direct_db": return "AI bot / direct DB";
    default: return type || "Unknown";
  }
}

function kindFor(action: string, kind?: AuditKind): AuditKind {
  if (kind) return kind;
  if (action === "view") return "view";
  if (action === "login") return "login";
  return "change";
}

export async function insertAuditLog(log: {
  action: AuditAction;
  entity: string;
  entityId: number;
  details?: any;
  performedBy?: string;
  actorType?: ActorType;
  kind?: AuditKind;
  userId?: number | null;
  userEmail?: string | null;
  userRole?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  requestId?: string | null;
  route?: string | null;
}) {
  const ctx = getAuditContext();
  const user = ctx?.user;
  const performedBy = log.performedBy
    || user?.email
    || (user?.bot ? `bot:${user.bot}` : undefined)
    || (user?.id != null ? String(user.id) : undefined)
    || "system";
  const actorType = log.actorType
    || (user?.bot ? "ai_bot" : undefined)
    || classifyActor(performedBy);
  const userEmail = log.userEmail ?? user?.email ?? (performedBy.includes("@") ? performedBy : null);
  const userId = log.userId ?? user?.id ?? null;
  const userRole = log.userRole ?? user?.role ?? null;

  try {
    await db.insert(auditLogsTable).values({
      action: log.action,
      entity: log.entity,
      entityId: log.entityId,
      details: log.details ? JSON.stringify(redactSecrets(log.details)) : null,
      performedBy,
      userId,
      userEmail,
      userRole,
      actorType,
      ipAddress: log.ipAddress ?? ctx?.ip ?? null,
      userAgent: log.userAgent ?? ctx?.userAgent ?? null,
      requestId: log.requestId ?? ctx?.requestId ?? null,
      route: log.route ?? ctx?.route ?? null,
      kind: kindFor(log.action, log.kind),
    });
  } catch (error) {
    console.error("Failed to insert audit log:", error);
  }
}
