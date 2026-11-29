import { AsyncLocalStorage } from "node:async_hooks";
import type { Request, Response, NextFunction } from "express";
import { randomUUID } from "node:crypto";

export type AuditActor = { id?: number; email?: string; role?: string; bot?: string } | null;

export type AuditContext = {
  requestId: string;
  ip?: string;
  userAgent?: string;
  route?: string;
  user?: AuditActor;
};

export const auditAls = new AsyncLocalStorage<AuditContext>();

export function getAuditContext(): AuditContext | undefined {
  return auditAls.getStore();
}

export function setAuditUser(user: AuditActor) {
  const store = auditAls.getStore();
  if (store) store.user = user;
}

export function clientIp(req: Request): string {
  const forwarded = (req.headers["x-forwarded-for"] as string | undefined)?.split(",")[0]?.trim();
  return forwarded || req.ip || "unknown";
}

/** Start a request-scoped audit context (request id, IP, user agent). */
export function auditContextMiddleware(req: Request, res: Response, next: NextFunction) {
  const requestId = String(req.headers["x-request-id"] || "").trim() || randomUUID();
  res.setHeader("X-Request-Id", requestId);
  const ctx: AuditContext = {
    requestId,
    ip: clientIp(req),
    userAgent: String(req.headers["user-agent"] || "").slice(0, 500) || undefined,
    route: req.path,
  };
  auditAls.run(ctx, () => next());
}
