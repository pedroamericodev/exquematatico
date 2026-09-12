CREATE TABLE "redefinicao" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"usuario_id" integer NOT NULL,
	"expira_em" timestamp (0) with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "redefinicao" ADD CONSTRAINT "redefinicao_usuario_id_usuario_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuario"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_redefinicao_usuario" ON "redefinicao" USING btree ("usuario_id");