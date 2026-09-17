CREATE TABLE "auditoria" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "auditoria_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"ator" text NOT NULL,
	"acao" text NOT NULL,
	"alvo" text NOT NULL,
	"criado_em" timestamp (0) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "usuario" ADD COLUMN "papel" text DEFAULT 'usuario' NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_auditoria_criado_em" ON "auditoria" USING btree ("criado_em");--> statement-breakpoint
ALTER TABLE "usuario" ADD CONSTRAINT "usuario_papel" CHECK ("usuario"."papel" IN ('usuario', 'owner'));--> statement-breakpoint
-- Primeiro owner. Banco sem essa conta (dev, testes) não muda nada; em produção ela já existe.
UPDATE "usuario" SET "papel" = 'owner' WHERE "email" = 'pedruamerico@gmail.com';
