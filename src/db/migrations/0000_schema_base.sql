CREATE TYPE "public"."account_type" AS ENUM('checking', 'savings', 'cash', 'benefit', 'credit_liability');--> statement-breakpoint
CREATE TYPE "public"."entry_direction" AS ENUM('in', 'out');--> statement-breakpoint
CREATE TYPE "public"."entry_kind" AS ENUM('expense', 'income', 'salary', 'benefit_credit', 'cashback', 'fee', 'refund', 'adjustment');--> statement-breakpoint
CREATE TYPE "public"."instrument_type" AS ENUM('debit_card', 'credit_card', 'benefit_card', 'pix', 'cash', 'other');--> statement-breakpoint
CREATE TYPE "public"."member_role" AS ENUM('owner', 'member');--> statement-breakpoint
CREATE TYPE "public"."ownership" AS ENUM('individual', 'shared');--> statement-breakpoint
CREATE TABLE "card_profiles" (
	"id" uuid PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"closing_day" integer NOT NULL,
	"due_day" integer NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "card_profiles_account_key" UNIQUE("account_id"),
	CONSTRAINT "card_profiles_closing_check" CHECK ("card_profiles"."closing_day" between 1 and 31),
	CONSTRAINT "card_profiles_due_check" CHECK ("card_profiles"."due_day" between 1 and 31)
);
--> statement-breakpoint
CREATE TABLE "financial_accounts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" text NOT NULL,
	"type" "account_type" NOT NULL,
	"ownership" "ownership" DEFAULT 'shared' NOT NULL,
	"owner_member_id" uuid,
	"restricted" boolean DEFAULT false NOT NULL,
	"currency" text DEFAULT 'BRL' NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "financial_accounts_workspace_id_key" UNIQUE("workspace_id","id"),
	CONSTRAINT "financial_accounts_owner_check" CHECK (("financial_accounts"."ownership" = 'individual') = ("financial_accounts"."owner_member_id" is not null)),
	CONSTRAINT "financial_accounts_benefit_check" CHECK ("financial_accounts"."type" <> 'benefit' or "financial_accounts"."restricted"),
	CONSTRAINT "financial_accounts_currency_check" CHECK (char_length("financial_accounts"."currency") = 3)
);
--> statement-breakpoint
CREATE TABLE "instruments" (
	"id" uuid PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"holder_id" uuid NOT NULL,
	"name" text NOT NULL,
	"type" "instrument_type" NOT NULL,
	"last4" text,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "instruments_workspace_id_key" UNIQUE("workspace_id","id"),
	CONSTRAINT "instruments_last4_check" CHECK ("instruments"."last4" is null or "instruments"."last4" ~ '^[0-9]{4}$')
);
--> statement-breakpoint
CREATE TABLE "categories" (
	"id" uuid PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"system_key" text,
	"name" text,
	"benefit_allowed" boolean DEFAULT false NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "categories_workspace_id_key" UNIQUE("workspace_id","id"),
	CONSTRAINT "categories_label_check" CHECK ("categories"."system_key" is not null or "categories"."name" is not null)
);
--> statement-breakpoint
CREATE TABLE "merchants" (
	"id" uuid PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" text NOT NULL,
	"normalized_name" text NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "merchants_workspace_id_key" UNIQUE("workspace_id","id"),
	CONSTRAINT "merchants_normalized_key" UNIQUE("workspace_id","normalized_name")
);
--> statement-breakpoint
CREATE TABLE "transactions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"instrument_id" uuid,
	"kind" "entry_kind" NOT NULL,
	"direction" "entry_direction" NOT NULL,
	"amount_minor" bigint NOT NULL,
	"currency" text DEFAULT 'BRL' NOT NULL,
	"purchase_date" date NOT NULL,
	"competence_month" date NOT NULL,
	"due_date" date,
	"settled_date" date,
	"description" text,
	"category_id" uuid,
	"merchant_id" uuid,
	"registered_by_member_id" uuid NOT NULL,
	"performed_by_holder_id" uuid,
	"ownership" "ownership" DEFAULT 'shared' NOT NULL,
	"owner_member_id" uuid,
	"reverses_id" uuid,
	"idempotency_key" text,
	"historical" boolean DEFAULT false NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "transactions_workspace_id_key" UNIQUE("workspace_id","id"),
	CONSTRAINT "transactions_idempotency_key" UNIQUE("workspace_id","idempotency_key"),
	CONSTRAINT "transactions_amount_check" CHECK ("transactions"."amount_minor" > 0),
	CONSTRAINT "transactions_currency_check" CHECK (char_length("transactions"."currency") = 3),
	CONSTRAINT "transactions_direction_check" CHECK (("transactions"."kind" in ('expense', 'fee') and "transactions"."direction" = 'out') or ("transactions"."kind" in ('income', 'salary', 'benefit_credit', 'cashback', 'refund') and "transactions"."direction" = 'in') or "transactions"."kind" = 'adjustment'),
	CONSTRAINT "transactions_competence_check" CHECK (extract(day from "transactions"."competence_month") = 1),
	CONSTRAINT "transactions_refund_check" CHECK (("transactions"."kind" = 'refund') = ("transactions"."reverses_id" is not null)),
	CONSTRAINT "transactions_owner_check" CHECK (("transactions"."ownership" = 'individual') = ("transactions"."owner_member_id" is not null))
);
--> statement-breakpoint
CREATE TABLE "transfers" (
	"id" uuid PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"from_account_id" uuid NOT NULL,
	"to_account_id" uuid NOT NULL,
	"amount_minor" bigint NOT NULL,
	"currency" text DEFAULT 'BRL' NOT NULL,
	"transfer_date" date NOT NULL,
	"settled_date" date,
	"description" text,
	"registered_by_member_id" uuid NOT NULL,
	"idempotency_key" text,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "transfers_workspace_id_key" UNIQUE("workspace_id","id"),
	CONSTRAINT "transfers_idempotency_key" UNIQUE("workspace_id","idempotency_key"),
	CONSTRAINT "transfers_amount_check" CHECK ("transfers"."amount_minor" > 0),
	CONSTRAINT "transfers_currency_check" CHECK (char_length("transfers"."currency") = 3),
	CONSTRAINT "transfers_accounts_check" CHECK ("transfers"."from_account_id" <> "transfers"."to_account_id")
);
--> statement-breakpoint
CREATE TABLE "holders" (
	"id" uuid PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"member_id" uuid,
	"name" text NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "holders_workspace_id_key" UNIQUE("workspace_id","id")
);
--> statement-breakpoint
CREATE TABLE "invites" (
	"id" uuid PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"created_by_member_id" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"accepted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "invites_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "members" (
	"id" uuid PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role" "member_role" NOT NULL,
	"display_name" text NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "members_workspace_user_key" UNIQUE("workspace_id","user_id"),
	CONSTRAINT "members_workspace_id_key" UNIQUE("workspace_id","id")
);
--> statement-breakpoint
CREATE TABLE "workspaces" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"locale" text DEFAULT 'pt-BR' NOT NULL,
	"country" text DEFAULT 'BR' NOT NULL,
	"currency" text DEFAULT 'BRL' NOT NULL,
	"timezone" text DEFAULT 'America/Sao_Paulo' NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "workspaces_currency_check" CHECK (char_length("workspaces"."currency") = 3)
);
--> statement-breakpoint
ALTER TABLE "card_profiles" ADD CONSTRAINT "card_profiles_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "card_profiles" ADD CONSTRAINT "card_profiles_account_fk" FOREIGN KEY ("workspace_id","account_id") REFERENCES "public"."financial_accounts"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financial_accounts" ADD CONSTRAINT "financial_accounts_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financial_accounts" ADD CONSTRAINT "financial_accounts_owner_fk" FOREIGN KEY ("workspace_id","owner_member_id") REFERENCES "public"."members"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "instruments" ADD CONSTRAINT "instruments_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "instruments" ADD CONSTRAINT "instruments_account_fk" FOREIGN KEY ("workspace_id","account_id") REFERENCES "public"."financial_accounts"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "instruments" ADD CONSTRAINT "instruments_holder_fk" FOREIGN KEY ("workspace_id","holder_id") REFERENCES "public"."holders"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "categories" ADD CONSTRAINT "categories_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "merchants" ADD CONSTRAINT "merchants_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_account_fk" FOREIGN KEY ("workspace_id","account_id") REFERENCES "public"."financial_accounts"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_instrument_fk" FOREIGN KEY ("workspace_id","instrument_id") REFERENCES "public"."instruments"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_registered_by_fk" FOREIGN KEY ("workspace_id","registered_by_member_id") REFERENCES "public"."members"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_performed_by_fk" FOREIGN KEY ("workspace_id","performed_by_holder_id") REFERENCES "public"."holders"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_owner_fk" FOREIGN KEY ("workspace_id","owner_member_id") REFERENCES "public"."members"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_category_fk" FOREIGN KEY ("workspace_id","category_id") REFERENCES "public"."categories"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_merchant_fk" FOREIGN KEY ("workspace_id","merchant_id") REFERENCES "public"."merchants"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_reverses_fk" FOREIGN KEY ("workspace_id","reverses_id") REFERENCES "public"."transactions"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transfers" ADD CONSTRAINT "transfers_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transfers" ADD CONSTRAINT "transfers_from_account_fk" FOREIGN KEY ("workspace_id","from_account_id") REFERENCES "public"."financial_accounts"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transfers" ADD CONSTRAINT "transfers_to_account_fk" FOREIGN KEY ("workspace_id","to_account_id") REFERENCES "public"."financial_accounts"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transfers" ADD CONSTRAINT "transfers_registered_by_fk" FOREIGN KEY ("workspace_id","registered_by_member_id") REFERENCES "public"."members"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "holders" ADD CONSTRAINT "holders_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "holders" ADD CONSTRAINT "holders_member_fk" FOREIGN KEY ("workspace_id","member_id") REFERENCES "public"."members"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invites" ADD CONSTRAINT "invites_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invites" ADD CONSTRAINT "invites_creator_fk" FOREIGN KEY ("workspace_id","created_by_member_id") REFERENCES "public"."members"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "members" ADD CONSTRAINT "members_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "categories_system_key_idx" ON "categories" USING btree ("workspace_id","system_key") WHERE "categories"."system_key" is not null;--> statement-breakpoint
CREATE INDEX "transactions_competence_idx" ON "transactions" USING btree ("workspace_id","competence_month");--> statement-breakpoint
CREATE INDEX "transactions_account_idx" ON "transactions" USING btree ("workspace_id","account_id");