ALTER TABLE "auth"."user" ADD COLUMN "locale" text DEFAULT 'pt-BR' NOT NULL;--> statement-breakpoint
ALTER TABLE "categories" DROP COLUMN "benefit_allowed";--> statement-breakpoint
ALTER TABLE "auth"."user" ADD CONSTRAINT "user_locale_check" CHECK ("auth"."user"."locale" in ('pt-BR', 'en'));