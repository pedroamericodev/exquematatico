ALTER TABLE "desenho" DROP CONSTRAINT "desenho_tipo";--> statement-breakpoint
ALTER TABLE "desenho" ADD COLUMN "pontos" jsonb;--> statement-breakpoint
ALTER TABLE "desenho" ADD CONSTRAINT "desenho_tipo" CHECK ("desenho"."tipo" IN ('mov', 'passe', 'livre'));