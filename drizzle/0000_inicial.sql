CREATE TABLE "anotacao" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "anotacao_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"variacao_id" integer NOT NULL,
	"texto" text NOT NULL,
	"x" double precision NOT NULL,
	"y" double precision NOT NULL,
	"ordem" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "anotacao_coordenadas" CHECK ("anotacao"."x" BETWEEN 0 AND 100 AND "anotacao"."y" BETWEEN 0 AND 100)
);
--> statement-breakpoint
CREATE TABLE "desenho" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "desenho_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"variacao_id" integer NOT NULL,
	"tipo" text NOT NULL,
	"x1" double precision NOT NULL,
	"y1" double precision NOT NULL,
	"x2" double precision NOT NULL,
	"y2" double precision NOT NULL,
	"ordem" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "desenho_tipo" CHECK ("desenho"."tipo" IN ('mov', 'passe')),
	CONSTRAINT "desenho_coordenadas" CHECK ("desenho"."x1" BETWEEN 0 AND 100 AND "desenho"."y1" BETWEEN 0 AND 100 AND "desenho"."x2" BETWEEN 0 AND 100 AND "desenho"."y2" BETWEEN 0 AND 100)
);
--> statement-breakpoint
CREATE TABLE "esquema" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "esquema_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"nome" text NOT NULL,
	"formacao" text NOT NULL,
	"tipo" text NOT NULL,
	"anotacoes" text DEFAULT '' NOT NULL,
	"criado_em" timestamp (0) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "esquema_tipo" CHECK ("esquema"."tipo" IN ('ofensivo', 'defensivo', 'bola_parada'))
);
--> statement-breakpoint
CREATE TABLE "jogador" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "jogador_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"variacao_id" integer NOT NULL,
	"time" text NOT NULL,
	"numero" integer NOT NULL,
	"papel" text NOT NULL,
	"em_campo" boolean DEFAULT true NOT NULL,
	"x" double precision,
	"y" double precision,
	CONSTRAINT "jogador_numero_unico" UNIQUE("variacao_id","time","numero"),
	CONSTRAINT "jogador_time" CHECK ("jogador"."time" IN ('casa', 'visitante')),
	CONSTRAINT "jogador_numero" CHECK ("jogador"."numero" BETWEEN 1 AND 99),
	CONSTRAINT "jogador_coordenadas" CHECK ("jogador"."x" BETWEEN 0 AND 100 AND "jogador"."y" BETWEEN 0 AND 100)
);
--> statement-breakpoint
CREATE TABLE "variacao" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "variacao_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"esquema_id" integer NOT NULL,
	"chave" text NOT NULL,
	"nome" text NOT NULL,
	"ordem" integer NOT NULL,
	"bola_x" double precision DEFAULT 50 NOT NULL,
	"bola_y" double precision DEFAULT 50 NOT NULL,
	CONSTRAINT "variacao_chave" CHECK ("variacao"."chave" IN ('padrao', 'ofensivo', 'defensivo', 'custom')),
	CONSTRAINT "variacao_bola" CHECK ("variacao"."bola_x" BETWEEN 0 AND 100 AND "variacao"."bola_y" BETWEEN 0 AND 100)
);
--> statement-breakpoint
CREATE TABLE "zona" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "zona_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"variacao_id" integer NOT NULL,
	"time" text NOT NULL,
	"x" double precision NOT NULL,
	"y" double precision NOT NULL,
	"largura" double precision NOT NULL,
	"altura" double precision NOT NULL,
	"ordem" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "zona_time" CHECK ("zona"."time" IN ('casa', 'visitante', 'neutra')),
	CONSTRAINT "zona_coordenadas" CHECK ("zona"."x" BETWEEN 0 AND 100 AND "zona"."y" BETWEEN 0 AND 100),
	CONSTRAINT "zona_tamanho" CHECK ("zona"."largura" > 0 AND "zona"."largura" <= 100 AND "zona"."altura" > 0 AND "zona"."altura" <= 100)
);
--> statement-breakpoint
ALTER TABLE "anotacao" ADD CONSTRAINT "anotacao_variacao_id_variacao_id_fk" FOREIGN KEY ("variacao_id") REFERENCES "public"."variacao"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "desenho" ADD CONSTRAINT "desenho_variacao_id_variacao_id_fk" FOREIGN KEY ("variacao_id") REFERENCES "public"."variacao"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jogador" ADD CONSTRAINT "jogador_variacao_id_variacao_id_fk" FOREIGN KEY ("variacao_id") REFERENCES "public"."variacao"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "variacao" ADD CONSTRAINT "variacao_esquema_id_esquema_id_fk" FOREIGN KEY ("esquema_id") REFERENCES "public"."esquema"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "zona" ADD CONSTRAINT "zona_variacao_id_variacao_id_fk" FOREIGN KEY ("variacao_id") REFERENCES "public"."variacao"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_anotacao_variacao" ON "anotacao" USING btree ("variacao_id");--> statement-breakpoint
CREATE INDEX "idx_desenho_variacao" ON "desenho" USING btree ("variacao_id");--> statement-breakpoint
CREATE INDEX "idx_variacao_esquema" ON "variacao" USING btree ("esquema_id");--> statement-breakpoint
CREATE INDEX "idx_zona_variacao" ON "zona" USING btree ("variacao_id");