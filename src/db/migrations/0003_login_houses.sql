CREATE POLICY "members_login_read" ON "members" AS PERMISSIVE FOR SELECT TO broc_app USING ("user_id" = nullif(current_setting('app.user_id', true), '')::uuid);
--> statement-breakpoint
CREATE POLICY "workspaces_login_read" ON "workspaces" AS PERMISSIVE FOR SELECT TO broc_app USING (EXISTS (SELECT 1 FROM "members" m WHERE m."workspace_id" = "workspaces"."id" AND m."user_id" = nullif(current_setting('app.user_id', true), '')::uuid AND m."deleted_at" IS NULL));
