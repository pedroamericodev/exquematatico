CREATE TABLE "convite" (
	"codigo" text PRIMARY KEY NOT NULL,
	"criado_em" timestamp (0) with time zone DEFAULT now() NOT NULL,
	"usado_em" timestamp (0) with time zone,
	"usuario_id" integer
);
--> statement-breakpoint
CREATE TABLE "usuario" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "usuario_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"email" text NOT NULL,
	"senha_hash" text NOT NULL,
	"plano" text DEFAULT 'free' NOT NULL,
	"criado_em" timestamp (0) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "usuario_email_unico" UNIQUE("email"),
	CONSTRAINT "usuario_plano" CHECK ("usuario"."plano" IN ('free', 'premium'))
);
--> statement-breakpoint
ALTER TABLE "esquema" ADD COLUMN "usuario_id" integer;--> statement-breakpoint
-- Esquemas anteriores às contas ganham um dono provisório, sem senha válida (não faz login).
-- `npm run usuario -- <email> --premium` transfere esses esquemas para a conta real e apaga o
-- provisório. Banco sem esquemas não cria nada.
INSERT INTO "usuario" ("email", "senha_hash", "plano")
SELECT 'legado@exquematatico.local', '!', 'premium' WHERE EXISTS (SELECT 1 FROM "esquema");--> statement-breakpoint
UPDATE "esquema" SET "usuario_id" = (SELECT "id" FROM "usuario" WHERE "email" = 'legado@exquematatico.local');--> statement-breakpoint
ALTER TABLE "esquema" ALTER COLUMN "usuario_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "convite" ADD CONSTRAINT "convite_usuario_id_usuario_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuario"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "esquema" ADD CONSTRAINT "esquema_usuario_id_usuario_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuario"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_esquema_usuario" ON "esquema" USING btree ("usuario_id");