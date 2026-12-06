CREATE TABLE "income_rules" (
	"id" uuid PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" text NOT NULL,
	"amount_minor" bigint NOT NULL,
	"ownership" "ownership" DEFAULT 'individual' NOT NULL,
	"owner_member_id" uuid,
	"receive_day" integer NOT NULL,
	"start_month" date NOT NULL,
	"end_month" date,
	"registered_by_member_id" uuid NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "income_rules_workspace_id_key" UNIQUE("workspace_id","id"),
	CONSTRAINT "income_rules_amount_check" CHECK ("income_rules"."amount_minor" > 0),
	CONSTRAINT "income_rules_day_check" CHECK ("income_rules"."receive_day" between 1 and 31),
	CONSTRAINT "income_rules_months_check" CHECK (extract(day from "income_rules"."start_month") = 1 and ("income_rules"."end_month" is null or (extract(day from "income_rules"."end_month") = 1 and "income_rules"."end_month" >= "income_rules"."start_month"))),
	CONSTRAINT "income_rules_owner_check" CHECK (("income_rules"."ownership" = 'individual') = ("income_rules"."owner_member_id" is not null))
);
--> statement-breakpoint
CREATE TABLE "planned_incomes" (
	"id" uuid PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"rule_id" uuid NOT NULL,
	"month" date NOT NULL,
	"expected_date" date NOT NULL,
	"amount_minor" bigint NOT NULL,
	"status" text DEFAULT 'planned' NOT NULL,
	"received_date" date,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "planned_incomes_workspace_id_key" UNIQUE("workspace_id","id"),
	CONSTRAINT "planned_incomes_rule_month_key" UNIQUE("workspace_id","rule_id","month"),
	CONSTRAINT "planned_incomes_amount_check" CHECK ("planned_incomes"."amount_minor" > 0),
	CONSTRAINT "planned_incomes_month_check" CHECK (extract(day from "planned_incomes"."month") = 1),
	CONSTRAINT "planned_incomes_status_check" CHECK ("planned_incomes"."status" in ('planned', 'received', 'skipped') and (("planned_incomes"."status" = 'received') = ("planned_incomes"."received_date" is not null)))
);
--> statement-breakpoint
ALTER TABLE "recurrence_rules" ADD COLUMN "amount_kind" text DEFAULT 'fixed' NOT NULL;--> statement-breakpoint
ALTER TABLE "income_rules" ADD CONSTRAINT "income_rules_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "income_rules" ADD CONSTRAINT "income_rules_owner_fk" FOREIGN KEY ("workspace_id","owner_member_id") REFERENCES "public"."members"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "income_rules" ADD CONSTRAINT "income_rules_registered_by_fk" FOREIGN KEY ("workspace_id","registered_by_member_id") REFERENCES "public"."members"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planned_incomes" ADD CONSTRAINT "planned_incomes_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planned_incomes" ADD CONSTRAINT "planned_incomes_rule_fk" FOREIGN KEY ("workspace_id","rule_id") REFERENCES "public"."income_rules"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "planned_incomes_month_idx" ON "planned_incomes" USING btree ("workspace_id","month");--> statement-breakpoint
ALTER TABLE "recurrence_rules" ADD CONSTRAINT "recurrence_rules_amount_kind_check" CHECK ("recurrence_rules"."amount_kind" in ('fixed', 'variable'));
--> statement-breakpoint
ALTER TABLE "income_rules" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "income_rules" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "income_rules_isolation" ON "income_rules" AS PERMISSIVE FOR ALL TO broc_app USING ("workspace_id" = nullif(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK ("workspace_id" = nullif(current_setting('app.workspace_id', true), '')::uuid);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "income_rules" TO broc_app;
--> statement-breakpoint
CREATE TRIGGER audit_income_rules AFTER INSERT OR UPDATE OR DELETE ON "income_rules" FOR EACH ROW EXECUTE FUNCTION public.audit_row();
--> statement-breakpoint
ALTER TABLE "planned_incomes" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "planned_incomes" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "planned_incomes_isolation" ON "planned_incomes" AS PERMISSIVE FOR ALL TO broc_app USING ("workspace_id" = nullif(current_setting('app.workspace_id', true), '')::uuid) WITH CHECK ("workspace_id" = nullif(current_setting('app.workspace_id', true), '')::uuid);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "planned_incomes" TO broc_app;
--> statement-breakpoint
CREATE TRIGGER audit_planned_incomes AFTER INSERT OR UPDATE OR DELETE ON "planned_incomes" FOR EACH ROW EXECUTE FUNCTION public.audit_row();
