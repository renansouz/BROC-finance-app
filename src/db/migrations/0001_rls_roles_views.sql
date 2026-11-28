DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'broc_app') THEN CREATE ROLE broc_app NOLOGIN; END IF; END $$;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO broc_app;
--> statement-breakpoint
ALTER TABLE "workspaces" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "workspaces" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "workspaces_isolation" ON "workspaces" AS PERMISSIVE FOR ALL TO broc_app USING ("id" = nullif(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK ("id" = nullif(current_setting('app.workspace_id', true), '')::uuid);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "workspaces" TO broc_app;
--> statement-breakpoint
ALTER TABLE "members" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "members" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "members_isolation" ON "members" AS PERMISSIVE FOR ALL TO broc_app USING ("workspace_id" = nullif(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK ("workspace_id" = nullif(current_setting('app.workspace_id', true), '')::uuid);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "members" TO broc_app;
--> statement-breakpoint
ALTER TABLE "holders" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "holders" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "holders_isolation" ON "holders" AS PERMISSIVE FOR ALL TO broc_app USING ("workspace_id" = nullif(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK ("workspace_id" = nullif(current_setting('app.workspace_id', true), '')::uuid);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "holders" TO broc_app;
--> statement-breakpoint
ALTER TABLE "invites" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "invites" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "invites_isolation" ON "invites" AS PERMISSIVE FOR ALL TO broc_app USING ("workspace_id" = nullif(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK ("workspace_id" = nullif(current_setting('app.workspace_id', true), '')::uuid);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "invites" TO broc_app;
--> statement-breakpoint
ALTER TABLE "financial_accounts" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "financial_accounts" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "financial_accounts_isolation" ON "financial_accounts" AS PERMISSIVE FOR ALL TO broc_app USING ("workspace_id" = nullif(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK ("workspace_id" = nullif(current_setting('app.workspace_id', true), '')::uuid);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "financial_accounts" TO broc_app;
--> statement-breakpoint
ALTER TABLE "card_profiles" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "card_profiles" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "card_profiles_isolation" ON "card_profiles" AS PERMISSIVE FOR ALL TO broc_app USING ("workspace_id" = nullif(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK ("workspace_id" = nullif(current_setting('app.workspace_id', true), '')::uuid);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "card_profiles" TO broc_app;
--> statement-breakpoint
ALTER TABLE "instruments" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "instruments" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "instruments_isolation" ON "instruments" AS PERMISSIVE FOR ALL TO broc_app USING ("workspace_id" = nullif(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK ("workspace_id" = nullif(current_setting('app.workspace_id', true), '')::uuid);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "instruments" TO broc_app;
--> statement-breakpoint
ALTER TABLE "categories" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "categories" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "categories_isolation" ON "categories" AS PERMISSIVE FOR ALL TO broc_app USING ("workspace_id" = nullif(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK ("workspace_id" = nullif(current_setting('app.workspace_id', true), '')::uuid);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "categories" TO broc_app;
--> statement-breakpoint
ALTER TABLE "merchants" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "merchants" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "merchants_isolation" ON "merchants" AS PERMISSIVE FOR ALL TO broc_app USING ("workspace_id" = nullif(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK ("workspace_id" = nullif(current_setting('app.workspace_id', true), '')::uuid);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "merchants" TO broc_app;
--> statement-breakpoint
ALTER TABLE "transactions" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "transactions" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "transactions_isolation" ON "transactions" AS PERMISSIVE FOR ALL TO broc_app USING ("workspace_id" = nullif(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK ("workspace_id" = nullif(current_setting('app.workspace_id', true), '')::uuid);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "transactions" TO broc_app;
--> statement-breakpoint
ALTER TABLE "transfers" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "transfers" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "transfers_isolation" ON "transfers" AS PERMISSIVE FOR ALL TO broc_app USING ("workspace_id" = nullif(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK ("workspace_id" = nullif(current_setting('app.workspace_id', true), '')::uuid);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "transfers" TO broc_app;
--> statement-breakpoint
CREATE VIEW "ledger_entries" WITH (security_invoker = true) AS
SELECT t.workspace_id, 'transaction'::text AS source, t.id AS source_id, t.account_id, t.kind::text AS kind,
  CASE WHEN t.direction = 'in' THEN t.amount_minor ELSE -t.amount_minor END AS signed_minor,
  t.currency, t.purchase_date AS entry_date, t.competence_month, t.settled_date
FROM transactions t WHERE t.deleted_at IS NULL
UNION ALL
SELECT tr.workspace_id, 'transfer'::text, tr.id, tr.from_account_id, 'transfer_out'::text,
  -tr.amount_minor, tr.currency, tr.transfer_date, NULL::date, tr.settled_date
FROM transfers tr WHERE tr.deleted_at IS NULL
UNION ALL
SELECT tr.workspace_id, 'transfer'::text, tr.id, tr.to_account_id, 'transfer_in'::text,
  tr.amount_minor, tr.currency, tr.transfer_date, NULL::date, tr.settled_date
FROM transfers tr WHERE tr.deleted_at IS NULL;
--> statement-breakpoint
CREATE VIEW "account_balances" WITH (security_invoker = true) AS
SELECT a.workspace_id, a.id AS account_id, a.type, a.restricted,
  coalesce(sum(l.signed_minor), 0)::bigint AS balance_minor
FROM financial_accounts a
LEFT JOIN ledger_entries l ON l.workspace_id = a.workspace_id AND l.account_id = a.id
WHERE a.deleted_at IS NULL
GROUP BY a.workspace_id, a.id;
--> statement-breakpoint
GRANT SELECT ON "ledger_entries" TO broc_app;
--> statement-breakpoint
GRANT SELECT ON "account_balances" TO broc_app;
