-- Additive audit trail fields. Nullable columns so the running app can keep writing the old shape.
ALTER TABLE "audit_logs"
  ADD COLUMN IF NOT EXISTS "user_id" integer,
  ADD COLUMN IF NOT EXISTS "user_email" varchar(255),
  ADD COLUMN IF NOT EXISTS "user_role" varchar(50),
  ADD COLUMN IF NOT EXISTS "actor_type" varchar(32),
  ADD COLUMN IF NOT EXISTS "ip_address" varchar(100),
  ADD COLUMN IF NOT EXISTS "user_agent" text,
  ADD COLUMN IF NOT EXISTS "request_id" varchar(64),
  ADD COLUMN IF NOT EXISTS "route" varchar(200),
  ADD COLUMN IF NOT EXISTS "kind" varchar(20);
--> statement-breakpoint

UPDATE "audit_logs" SET "kind" = 'change' WHERE "kind" IS NULL;
--> statement-breakpoint

-- Classify existing rows: emails and numeric user ids are Staff; known automations are System; other tags (e.g. khalid-it) are AI bot.
UPDATE "audit_logs" SET "actor_type" = CASE
  WHEN "performed_by" IS NULL OR btrim("performed_by") = '' OR lower("performed_by") IN ('system') THEN 'system'
  WHEN lower("performed_by") IN ('ical-setup', 'ical-sync', 'ical', 'cron', 'scheduler', 'auto-statements', 'auto_statements') THEN 'system'
  WHEN "performed_by" ~* '^(system|auto|cron):' THEN 'system'
  WHEN "performed_by" ~ '^[^@\s]+@[^@\s]+$' THEN 'staff'
  WHEN "performed_by" ~ '^[0-9]+$' THEN 'staff'
  ELSE 'ai_bot'
END
WHERE "actor_type" IS NULL;
--> statement-breakpoint

UPDATE "audit_logs" AS a
SET "user_id" = u.id, "user_email" = u.email, "user_role" = u.role
FROM "users" AS u
WHERE a.actor_type = 'staff' AND a.user_id IS NULL AND (
  (a.performed_by ~ '^[0-9]+$' AND u.id = a.performed_by::integer)
  OR lower(a.performed_by) = lower(u.email)
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS audit_logs_created_at_idx ON "audit_logs" ("created_at" DESC);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS audit_logs_actor_type_idx ON "audit_logs" ("actor_type");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS audit_logs_entity_idx ON "audit_logs" ("entity");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS audit_logs_kind_idx ON "audit_logs" ("kind");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS audit_logs_user_email_idx ON "audit_logs" ("user_email");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS audit_logs_view_dedup_idx ON "audit_logs" ("user_id", "route", "created_at") WHERE "kind" = 'view';
