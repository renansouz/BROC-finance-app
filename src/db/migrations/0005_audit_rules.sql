ALTER TABLE "audit_log" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "audit_log" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "audit_log_isolation" ON "audit_log" AS PERMISSIVE FOR ALL TO broc_app USING ("workspace_id" = nullif(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK ("workspace_id" = nullif(current_setting('app.workspace_id', true), '')::uuid);
--> statement-breakpoint
GRANT SELECT, INSERT ON "audit_log" TO broc_app;
--> statement-breakpoint
CREATE FUNCTION public.audit_row() RETURNS trigger LANGUAGE plpgsql AS $fn$
DECLARE
  rec jsonb;
BEGIN
  IF TG_OP = 'DELETE' THEN
    rec := to_jsonb(OLD);
  ELSE
    rec := to_jsonb(NEW);
  END IF;
  INSERT INTO public.audit_log (workspace_id, table_name, row_id, operation, old_data, new_data)
  VALUES (
    (rec ->> 'workspace_id')::uuid,
    TG_TABLE_NAME,
    rec ->> 'id',
    TG_OP,
    CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE to_jsonb(OLD) END,
    CASE WHEN TG_OP = 'DELETE' THEN NULL ELSE to_jsonb(NEW) END
  );
  RETURN NULL;
END
$fn$;
--> statement-breakpoint
CREATE TRIGGER audit_transactions AFTER INSERT OR UPDATE OR DELETE ON "transactions" FOR EACH ROW EXECUTE FUNCTION public.audit_row();
--> statement-breakpoint
CREATE TRIGGER audit_transfers AFTER INSERT OR UPDATE OR DELETE ON "transfers" FOR EACH ROW EXECUTE FUNCTION public.audit_row();
--> statement-breakpoint
CREATE TRIGGER audit_financial_accounts AFTER INSERT OR UPDATE OR DELETE ON "financial_accounts" FOR EACH ROW EXECUTE FUNCTION public.audit_row();
--> statement-breakpoint
CREATE TRIGGER audit_members AFTER INSERT OR UPDATE OR DELETE ON "members" FOR EACH ROW EXECUTE FUNCTION public.audit_row();
--> statement-breakpoint
CREATE TRIGGER audit_invites AFTER INSERT OR UPDATE OR DELETE ON "invites" FOR EACH ROW EXECUTE FUNCTION public.audit_row();
--> statement-breakpoint
CREATE FUNCTION public.audit_log_append_only() RETURNS trigger LANGUAGE plpgsql AS $fn$
BEGIN
  RAISE EXCEPTION 'audit_log só aceita INSERT' USING ERRCODE = 'restrict_violation';
END
$fn$;
--> statement-breakpoint
CREATE TRIGGER audit_log_no_change BEFORE UPDATE OR DELETE ON "audit_log" FOR EACH ROW EXECUTE FUNCTION public.audit_log_append_only();
--> statement-breakpoint
CREATE TRIGGER audit_log_no_truncate BEFORE TRUNCATE ON "audit_log" FOR EACH STATEMENT EXECUTE FUNCTION public.audit_log_append_only();
