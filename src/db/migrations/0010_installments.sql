CREATE TABLE "installments" (
	"id" uuid PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"purchase_id" uuid NOT NULL,
	"number" integer NOT NULL,
	"count" integer NOT NULL,
	"amount_minor" bigint NOT NULL,
	"statement_month" date NOT NULL,
	"due_date" date NOT NULL,
	"settled_date" date,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "installments_workspace_id_key" UNIQUE("workspace_id","id"),
	CONSTRAINT "installments_amount_check" CHECK ("installments"."amount_minor" > 0),
	CONSTRAINT "installments_number_check" CHECK ("installments"."number" between 1 and "installments"."count" and "installments"."count" between 2 and 60),
	CONSTRAINT "installments_statement_check" CHECK (extract(day from "installments"."statement_month") = 1)
);
--> statement-breakpoint
ALTER TABLE "installments" ADD CONSTRAINT "installments_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "installments" ADD CONSTRAINT "installments_purchase_fk" FOREIGN KEY ("workspace_id","purchase_id") REFERENCES "public"."transactions"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "installments_purchase_number_idx" ON "installments" USING btree ("workspace_id","purchase_id","number") WHERE "installments"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "installments_due_idx" ON "installments" USING btree ("workspace_id","due_date");
--> statement-breakpoint
ALTER TABLE "installments" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "installments" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "installments_isolation" ON "installments" AS PERMISSIVE FOR ALL TO broc_app USING ("workspace_id" = nullif(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK ("workspace_id" = nullif(current_setting('app.workspace_id', true), '')::uuid);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "installments" TO broc_app;
--> statement-breakpoint
CREATE TRIGGER audit_installments AFTER INSERT OR UPDATE OR DELETE ON "installments" FOR EACH ROW EXECUTE FUNCTION public.audit_row();
