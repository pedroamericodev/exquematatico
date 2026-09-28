import { relations, sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";

import { CHAVES, PAPEIS, PLANOS, TIMES, TIMES_ZONA, TIPOS, TIPOS_DESENHO } from "../dominio";
import type { EtapaIn } from "../validacao";

const umDe = (coluna: AnyPgColumn, valores: readonly string[]) =>
  sql`${coluna} IN (${sql.raw(valores.map((v) => `'${v}'`).join(", "))})`;

// CHECK passa quando a expressão é NULL: x/y nulos do jogador no banco dispensam IS NULL.
const noCampo = (...colunas: AnyPgColumn[]) =>
  sql.join(
    colunas.map((c) => sql`${c} BETWEEN 0 AND 100`),
    sql` AND `,
  );

const pertenceAVariacao = () =>
  integer()
    .notNull()
    .references(() => variacao.id, { onDelete: "cascade" });

export const usuario = pgTable(
  "usuario",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    // Gravado já normalizado (trim + minúsculas); o unique compara o valor como está.
    email: text().notNull().unique("usuario_email_unico"),
    senha_hash: text().notNull(),
    plano: text({ enum: PLANOS }).notNull().default("free"),
    papel: text({ enum: PAPEIS }).notNull().default("usuario"),
    criado_em: timestamp({ withTimezone: true, precision: 0 }).notNull().defaultNow(),
  },
  (t) => [check("usuario_plano", umDe(t.plano, PLANOS)), check("usuario_papel", umDe(t.papel, PAPEIS))],
);

/** Ações do painel admin. Guarda emails, não FKs: o registro sobrevive à conta excluída. */
export const auditoria = pgTable(
  "auditoria",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    ator: text().notNull(),
    acao: text().notNull(),
    alvo: text().notNull(),
    criado_em: timestamp({ withTimezone: true, precision: 0 }).notNull().defaultNow(),
  },
  (t) => [index("idx_auditoria_criado_em").on(t.criado_em)],
);

/** Cadastro é fechado: cada conta nasce de um convite de uso único. */
export const convite = pgTable("convite", {
  codigo: text().primaryKey(),
  criado_em: timestamp({ withTimezone: true, precision: 0 }).notNull().defaultNow(),
  usado_em: timestamp({ withTimezone: true, precision: 0 }),
  usuario_id: integer().references(() => usuario.id, { onDelete: "set null" }),
});

/** Redefinição de senha por email: o token só existe em claro no link, aqui fica o hash. */
export const redefinicao = pgTable(
  "redefinicao",
  {
    token_hash: text().primaryKey(),
    usuario_id: integer()
      .notNull()
      .references(() => usuario.id, { onDelete: "cascade" }),
    expira_em: timestamp({ withTimezone: true, precision: 0 }).notNull(),
  },
  (t) => [index("idx_redefinicao_usuario").on(t.usuario_id)],
);

export const esquema = pgTable(
  "esquema",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    usuario_id: integer()
      .notNull()
      .references(() => usuario.id, { onDelete: "cascade" }),
    nome: text().notNull(),
    formacao: text().notNull(),
    tipo: text({ enum: TIPOS }).notNull(),
    anotacoes: text().notNull().default(""),
    /** Modo Pro Clubs: libera o arquétipo de cada jogador. */
    pro_clubs: boolean().notNull().default(false),
    criado_em: timestamp({ withTimezone: true, precision: 0 }).notNull().defaultNow(),
  },
  (t) => [index("idx_esquema_usuario").on(t.usuario_id), check("esquema_tipo", umDe(t.tipo, TIPOS))],
);

export const variacao = pgTable(
  "variacao",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    esquema_id: integer()
      .notNull()
      .references(() => esquema.id, { onDelete: "cascade" }),
    chave: text({ enum: CHAVES }).notNull(),
    nome: text().notNull(),
    ordem: integer().notNull(),
    bola_x: doublePrecision().notNull().default(50),
    bola_y: doublePrecision().notNull().default(50),
    // Etapas da jogada depois do início (que são as colunas e tabelas acima). Em JSONB, não em
    // tabelas: são sempre lidas e regravadas inteiras com a variação, nunca consultadas à parte.
    // Os limites de coordenada que os CHECKs garantem nas tabelas aqui vêm da validação.
    etapas: jsonb().$type<EtapaIn[]>().notNull().default([]),
  },
  (t) => [
    index("idx_variacao_esquema").on(t.esquema_id),
    check("variacao_chave", umDe(t.chave, CHAVES)),
    check("variacao_bola", noCampo(t.bola_x, t.bola_y)),
  ],
);

export const jogador = pgTable(
  "jogador",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    variacao_id: pertenceAVariacao(),
    time: text({ enum: TIMES }).notNull(),
    numero: integer().notNull(),
    papel: text().notNull(),
    /** Arquétipo de Pro Clubs; null fora do modo. */
    arquetipo: text(),
    /** Nome de quem joga na posição; null mostra papel ou arquétipo. */
    nome: text(),
    em_campo: boolean().notNull().default(true),
    x: doublePrecision(),
    y: doublePrecision(),
  },
  (t) => [
    // Começa por variacao_id: serve de índice da FK, dispensa o idx_jogador_variacao do SQLite.
    unique("jogador_numero_unico").on(t.variacao_id, t.time, t.numero),
    check("jogador_time", umDe(t.time, TIMES)),
    check("jogador_numero", sql`${t.numero} BETWEEN 1 AND 99`),
    check("jogador_coordenadas", noCampo(t.x, t.y)),
  ],
);

export const desenho = pgTable(
  "desenho",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    variacao_id: pertenceAVariacao(),
    tipo: text({ enum: TIPOS_DESENHO }).notNull(),
    x1: doublePrecision().notNull(),
    y1: doublePrecision().notNull(),
    x2: doublePrecision().notNull(),
    y2: doublePrecision().notNull(),
    /** Traço livre: x e y alternados, em % do campo. x1..y2 guardam o primeiro e o último ponto. */
    pontos: jsonb().$type<number[]>(),
    ordem: integer().notNull().default(0),
  },
  (t) => [
    index("idx_desenho_variacao").on(t.variacao_id),
    check("desenho_tipo", umDe(t.tipo, TIPOS_DESENHO)),
    check("desenho_coordenadas", noCampo(t.x1, t.y1, t.x2, t.y2)),
  ],
);

export const zona = pgTable(
  "zona",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    variacao_id: pertenceAVariacao(),
    time: text({ enum: TIMES_ZONA }).notNull(),
    x: doublePrecision().notNull(),
    y: doublePrecision().notNull(),
    largura: doublePrecision().notNull(),
    altura: doublePrecision().notNull(),
    ordem: integer().notNull().default(0),
  },
  (t) => [
    index("idx_zona_variacao").on(t.variacao_id),
    check("zona_time", umDe(t.time, TIMES_ZONA)),
    check("zona_coordenadas", noCampo(t.x, t.y)),
    check(
      "zona_tamanho",
      sql`${t.largura} > 0 AND ${t.largura} <= 100 AND ${t.altura} > 0 AND ${t.altura} <= 100`,
    ),
  ],
);

export const anotacao = pgTable(
  "anotacao",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    variacao_id: pertenceAVariacao(),
    texto: text().notNull(),
    x: doublePrecision().notNull(),
    y: doublePrecision().notNull(),
    ordem: integer().notNull().default(0),
  },
  (t) => [
    index("idx_anotacao_variacao").on(t.variacao_id),
    check("anotacao_coordenadas", noCampo(t.x, t.y)),
  ],
);

export const usuarioRelations = relations(usuario, ({ many }) => ({
  esquemas: many(esquema),
}));

export const esquemaRelations = relations(esquema, ({ one, many }) => ({
  usuario: one(usuario, { fields: [esquema.usuario_id], references: [usuario.id] }),
  variacoes: many(variacao),
}));

export const variacaoRelations = relations(variacao, ({ one, many }) => ({
  esquema: one(esquema, { fields: [variacao.esquema_id], references: [esquema.id] }),
  jogadores: many(jogador),
  desenhos: many(desenho),
  zonas: many(zona),
  anotacoes: many(anotacao),
}));

export const jogadorRelations = relations(jogador, ({ one }) => ({
  variacao: one(variacao, { fields: [jogador.variacao_id], references: [variacao.id] }),
}));

export const desenhoRelations = relations(desenho, ({ one }) => ({
  variacao: one(variacao, { fields: [desenho.variacao_id], references: [variacao.id] }),
}));

export const zonaRelations = relations(zona, ({ one }) => ({
  variacao: one(variacao, { fields: [zona.variacao_id], references: [variacao.id] }),
}));

export const anotacaoRelations = relations(anotacao, ({ one }) => ({
  variacao: one(variacao, { fields: [anotacao.variacao_id], references: [variacao.id] }),
}));
