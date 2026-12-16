-- Fix: comparing whole rows with json columns failed (no equality operator for json), so any UPDATE made
-- outside the API (scripts, bots, psql) on properties and similar tables errored. Compare as jsonb instead.
CREATE OR REPLACE FUNCTION audit_row_change()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  src text;
  actor text;
  atype text;
  before_row jsonb;
  after_row jsonb;
  action text;
  eid integer;
BEGIN
  src := current_setting('application_name', true);
  IF src = 'yallapms-api' THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  IF current_setting('app.audit_source', true) = 'api' THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  IF TG_OP = 'UPDATE' AND to_jsonb(NEW) IS NOT DISTINCT FROM to_jsonb(OLD) THEN
    RETURN NEW;
  END IF;

  action := lower(TG_OP);
  IF action = 'insert' THEN action := 'create'; END IF;

  before_row := CASE WHEN TG_OP IN ('UPDATE', 'DELETE') THEN audit_strip_secrets(to_jsonb(OLD)) ELSE NULL END;
  after_row  := CASE WHEN TG_OP IN ('UPDATE', 'INSERT') THEN audit_strip_secrets(to_jsonb(NEW)) ELSE NULL END;
  eid := COALESCE(NEW.id, OLD.id);

  actor := nullif(current_setting('app.actor', true), '');
  IF actor IS NULL THEN
    actor := nullif(src, '');
  END IF;
  IF actor IS NULL THEN
    actor := current_user;
  END IF;

  atype := nullif(current_setting('app.actor_type', true), '');
  IF atype IS NULL THEN
    atype := 'ai_bot_direct_db';
  END IF;

  INSERT INTO audit_logs (
    action, entity, entity_id, details, performed_by,
    actor_type, kind, user_email, route
  ) VALUES (
    action,
    TG_TABLE_NAME,
    eid,
    jsonb_build_object(
      'before', before_row,
      'after', after_row,
      'source', 'db_trigger',
      'db_user', current_user,
      'application_name', src
    )::text,
    actor,
    atype,
    'change',
    NULL,
    'db:' || TG_TABLE_NAME
  );
  RETURN COALESCE(NEW, OLD);
END;
$$;
