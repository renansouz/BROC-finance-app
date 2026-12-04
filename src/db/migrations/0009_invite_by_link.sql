ALTER TABLE "invites" ADD COLUMN "member_id" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "invites" ADD COLUMN "accepted_by_user_id" uuid;--> statement-breakpoint
ALTER TABLE "invites" ADD CONSTRAINT "invites_accepted_by_user_id_user_id_fk" FOREIGN KEY ("accepted_by_user_id") REFERENCES "auth"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invites" ADD CONSTRAINT "invites_member_fk" FOREIGN KEY ("workspace_id","member_id") REFERENCES "public"."members"("workspace_id","id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
-- Quem abre o link ainda não tem casa definida: a leitura do convite se abre só para
-- quem apresenta o hash do token (app.invite_hash), nunca por listagem.
CREATE POLICY "invites_token_lookup" ON "invites" AS PERMISSIVE FOR SELECT TO broc_app USING ("token_hash" = nullif(current_setting('app.invite_hash', true), ''));
