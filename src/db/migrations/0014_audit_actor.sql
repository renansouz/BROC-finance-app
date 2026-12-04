ALTER TABLE "audit_log" ADD COLUMN "actor_member_id" uuid;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.audit_row() RETURNS trigger LANGUAGE plpgsql AS $fn$
DECLARE
  rec jsonb;
BEGIN
  IF TG_OP = 'DELETE' THEN
    rec := to_jsonb(OLD);
  ELSE
    rec := to_jsonb(NEW);
  END IF;
  INSERT INTO public.audit_log (workspace_id, table_name, row_id, operation, old_data, new_data, actor_member_id)
  VALUES (
    (rec ->> 'workspace_id')::uuid,
    TG_TABLE_NAME,
    rec ->> 'id',
    TG_OP,
    CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE to_jsonb(OLD) END,
    CASE WHEN TG_OP = 'DELETE' THEN NULL ELSE to_jsonb(NEW) END,
    nullif(current_setting('app.member_id', true), '')::uuid
  );
  RETURN NULL;
END
$fn$;
