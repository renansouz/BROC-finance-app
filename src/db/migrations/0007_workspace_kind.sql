CREATE TYPE "public"."workspace_kind" AS ENUM('individual', 'family');--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "kind" "workspace_kind" DEFAULT 'family' NOT NULL;