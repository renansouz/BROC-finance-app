CREATE TABLE "planned_bills" (
	"id" uuid PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"rule_id" uuid NOT NULL,
	"month" date NOT NULL,
	"due_date" date NOT NULL,
	"amount_minor" bigint NOT NULL,
	"status" text DEFAULT 'planned' NOT NULL,
	"transaction_id" uuid,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "planned_bills_workspace_id_key" UNIQUE("workspace_id","id"),
	CONSTRAINT "planned_bills_rule_month_key" UNIQUE("workspace_id","rule_id","month"),
	CONSTRAINT "planned_bills_amount_check" CHECK ("planned_bills"."amount_minor" > 0),
	CONSTRAINT "planned_bills_month_check" CHECK (extract(day from "planned_bills"."month") = 1),
	CONSTRAINT "planned_bills_status_check" CHECK ("planned_bills"."status" in ('planned', 'paid', 'skipped') and (("planned_bills"."status" = 'paid') = ("planned_bills"."transaction_id" is not null)))
);
--> statement-breakpoint
CREATE TABLE "recurrence_rules" (
	"id" uuid PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" text NOT NULL,
	"amount_minor" bigint NOT NULL,
	"category_id" uuid NOT NULL,
	"instrument_id" uuid,
	"ownership" "ownership" DEFAULT 'shared' NOT NULL,
	"owner_member_id" uuid,
	"due_day" integer NOT NULL,
	"start_month" date NOT NULL,
	"end_month" date,
	"registered_by_member_id" uuid NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "recurrence_rules_workspace_id_key" UNIQUE("workspace_id","id"),
	CONSTRAINT "recurrence_rules_amount_check" CHECK ("recurrence_rules"."amount_minor" > 0),
	CONSTRAINT "recurrence_rules_day_check" CHECK ("recurrence_rules"."due_day" between 1 and 31),
	CONSTRAINT "recurrence_rules_months_check" CHECK (extract(day from "recurrence_rules"."start_month") = 1 and ("recurrence_rules"."end_month" is null or (extract(day from "recurrence_rules"."end_month") = 1 and "recurrence_rules"."end_month" >= "recurrence_rules"."start_month"))),
	CONSTRAINT "recurrence_rules_owner_check" CHECK (("recurrence_rules"."ownership" = 'individual') = ("recurrence_rules"."owner_member_id" is not null))
);
--> statement-breakpoint
ALTER TABLE "planned_bills" ADD CONSTRAINT "planned_bills_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planned_bills" ADD CONSTRAINT "planned_bills_rule_fk" FOREIGN KEY ("workspace_id","rule_id") REFERENCES "public"."recurrence_rules"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planned_bills" ADD CONSTRAINT "planned_bills_transaction_fk" FOREIGN KEY ("workspace_id","transaction_id") REFERENCES "public"."transactions"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurrence_rules" ADD CONSTRAINT "recurrence_rules_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurrence_rules" ADD CONSTRAINT "recurrence_rules_category_fk" FOREIGN KEY ("workspace_id","category_id") REFERENCES "public"."categories"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurrence_rules" ADD CONSTRAINT "recurrence_rules_instrument_fk" FOREIGN KEY ("workspace_id","instrument_id") REFERENCES "public"."instruments"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurrence_rules" ADD CONSTRAINT "recurrence_rules_owner_fk" FOREIGN KEY ("workspace_id","owner_member_id") REFERENCES "public"."members"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurrence_rules" ADD CONSTRAINT "recurrence_rules_registered_by_fk" FOREIGN KEY ("workspace_id","registered_by_member_id") REFERENCES "public"."members"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "planned_bills_month_idx" ON "planned_bills" USING btree ("workspace_id","month");--> statement-breakpoint
ALTER TABLE "recurrence_rules" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "recurrence_rules" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "recurrence_rules_isolation" ON "recurrence_rules" AS PERMISSIVE FOR ALL TO broc_app USING ("workspace_id" = nullif(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK ("workspace_id" = nullif(current_setting('app.workspace_id', true), '')::uuid);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "recurrence_rules" TO broc_app;
--> statement-breakpoint
CREATE TRIGGER audit_recurrence_rules AFTER INSERT OR UPDATE OR DELETE ON "recurrence_rules" FOR EACH ROW EXECUTE FUNCTION public.audit_row();
--> statement-breakpoint
ALTER TABLE "planned_bills" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "planned_bills" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "planned_bills_isolation" ON "planned_bills" AS PERMISSIVE FOR ALL TO broc_app USING ("workspace_id" = nullif(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK ("workspace_id" = nullif(current_setting('app.workspace_id', true), '')::uuid);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "planned_bills" TO broc_app;
--> statement-breakpoint
CREATE TRIGGER audit_planned_bills AFTER INSERT OR UPDATE OR DELETE ON "planned_bills" FOR EACH ROW EXECUTE FUNCTION public.audit_row();
