import { pgTable, serial, varchar, timestamp, integer, text } from "drizzle-orm/pg-core";

export const auditLogsTable = pgTable("audit_logs", {
  id: serial("id").primaryKey(),
  action: varchar("action", { length: 50 }).notNull(), // create, update, delete, patch, archive, view, login
  entity: varchar("entity", { length: 50 }).notNull(),
  entityId: integer("entity_id").notNull(),
  details: text("details"),
  performedBy: varchar("performed_by", { length: 255 }).notNull().default("system"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  userId: integer("user_id"),
  userEmail: varchar("user_email", { length: 255 }),
  userRole: varchar("user_role", { length: 50 }),
  actorType: varchar("actor_type", { length: 32 }),
  ipAddress: varchar("ip_address", { length: 100 }),
  userAgent: text("user_agent"),
  requestId: varchar("request_id", { length: 64 }),
  route: varchar("route", { length: 200 }),
  kind: varchar("kind", { length: 20 }),
});
