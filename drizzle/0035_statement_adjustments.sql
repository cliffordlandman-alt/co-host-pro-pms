-- 0035: statement adjustments. A booking added or changed after its statement month was sent/paid is not rejected;
-- the difference to the owner goes as a clear adjustment line into the next open statement (Clifford, 16 Dec 2026).
CREATE TABLE IF NOT EXISTS statement_adjustments (
  id serial PRIMARY KEY,
  property_id integer NOT NULL REFERENCES properties(id),
  reservation_id integer REFERENCES reservations(id),
  source_month text NOT NULL,
  target_month text,
  applied_statement_id integer REFERENCES owner_statements(id),
  kind text NOT NULL,
  amount numeric(12,2) NOT NULL,
  currency text NOT NULL DEFAULT 'AED',
  description text NOT NULL,
  created_by text,
  created_at timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS statement_adjustments_property_idx ON statement_adjustments (property_id, target_month);
--> statement-breakpoint
ALTER TABLE owner_statements ADD COLUMN IF NOT EXISTS adjustments_total numeric(12,2) NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE owner_statements ADD COLUMN IF NOT EXISTS adjustments text;
