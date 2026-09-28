// Camada de forma e tipo, equivalente aos modelos Pydantic do MVP: roda antes das regras de
// negócio de esquemas.ts e produz a mesma mensagem "Payload inválido em '<campo>': <motivo>.".
import { z } from "zod";
import { CHAVES, MAX_ARQUETIPO, MAX_NOME_JOGADOR, MAX_PONTOS_LIVRE, SITUACOES, TIMES, TIMES_ZONA, TIPOS, TIPOS_DESENHO } from "./dominio";

export class ErroValidacao extends Error {}

const coordenada = z.number().min(0).max(100);

const Jogador = z.object({
  numero: z.int().min(1).max(99),
  papel: z.string().min(1).max(12),
  arquetipo: z.string().min(1).max(MAX_ARQUETIPO).nullable().default(null),
  nome: z.string().max(MAX_NOME_JOGADOR).nullable().default(null),
  em_campo: z.boolean().default(true),
  x: coordenada.nullable().default(null),
  y: coordenada.nullable().default(null),
});

const Bola = z.object({
  x: coordenada.default(50),
  y: coordenada.default(50),
});

const Desenho = z
  .object({
    tipo: z.enum(TIPOS_DESENHO),
    x1: coordenada,
    y1: coordenada,
    x2: coordenada,
    y2: coordenada,
    pontos: z.array(coordenada).max(MAX_PONTOS_LIVRE * 2).nullable().default(null),
  })
  .refine((d) => d.tipo !== "livre" || (d.pontos !== null && d.pontos.length >= 4 && d.pontos.length % 2 === 0), {
    message: "O traço livre precisa de pelo menos dois pontos.",
    path: ["pontos"],
  });

const Zona = z.object({
  time: z.enum(TIMES_ZONA).default("neutra"),
  x: coordenada,
  y: coordenada,
  largura: z.number().gt(0).max(100),
  altura: z.number().gt(0).max(100),
});

const Anotacao = z.object({
  texto: z.string().min(1).max(40),
  x: coordenada,
  y: coordenada,
});

/** Onde um jogador em campo está numa etapa; quem não aparece fica onde estava na anterior. */
const Posicao = z.object({
  time: z.enum(TIMES),
  numero: z.int().min(1).max(99),
  x: coordenada,
  y: coordenada,
});

const Etapa = z.object({
  bola: Bola,
  posicoes: z.array(Posicao).default([]),
  desenhos: z.array(Desenho).default([]),
  zonas: z.array(Zona).default([]),
  anotacoes: z.array(Anotacao).default([]),
});

export const VariacaoIn = z.object({
  chave: z.enum(CHAVES).default("custom"),
  nome: z.string().max(60).nullable().default(null),
  /** Situação de bola parada que posiciona a variação nova; sem ela, copia o Padrão. */
  situacao: z.enum(SITUACOES).nullable().default(null),
  casa: z.array(Jogador).default([]),
  visitante: z.array(Jogador).default([]),
  bola: Bola.nullable().default(null),
  desenhos: z.array(Desenho).default([]),
  zonas: z.array(Zona).default([]),
  anotacoes: z.array(Anotacao).default([]),
  etapas: z.array(Etapa).default([]),
});

export const EsquemaIn = z.object({
  nome: z.string().min(1).max(80),
  formacao: z.string().min(3).max(20),
  tipo: z.enum(TIPOS),
  anotacoes: z.string().max(2000).default(""),
  pro_clubs: z.boolean().default(false),
  variacoes: z.array(VariacaoIn).nullable().default(null),
});

export const ListaQuery = z.object({
  tipo: z.enum(TIPOS).optional(),
});

export type VariacaoIn = z.infer<typeof VariacaoIn>;
export type EsquemaIn = z.infer<typeof EsquemaIn>;
export type JogadorIn = z.infer<typeof Jogador>;
export type EtapaIn = z.infer<typeof Etapa>;

const MOTIVOS: Record<string, string> = {
  string: "esperado texto",
  number: "esperado um número",
  int: "esperado um número inteiro",
  boolean: "esperado verdadeiro ou falso",
  array: "esperada uma lista",
  object: "esperado um objeto",
};

function motivo(issue: z.core.$ZodIssue): string {
  if (issue.code !== "invalid_type") return "valor inválido";
  if (issue.input === undefined) return "campo obrigatório";
  // z.int() só reporta "int" para número fracionário; texto ou null saem como "number".
  // O único inteiro dos modelos é o número da camisa.
  if (issue.path.at(-1) === "numero") return MOTIVOS.int;
  return MOTIVOS[issue.expected] ?? "valor inválido";
}

export function validarForma<T extends z.ZodType>(modelo: T, dados: unknown): z.infer<T> {
  const resultado = modelo.safeParse(dados, { reportInput: true });
  if (resultado.success) return resultado.data;
  const [issue] = resultado.error.issues;
  const campo = issue.path.join(".") || "payload";
  throw new ErroValidacao(`Payload inválido em '${campo}': ${motivo(issue)}.`);
}
