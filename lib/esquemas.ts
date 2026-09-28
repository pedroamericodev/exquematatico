// Operações de esquema no banco. Regras sem banco ficam em regras.ts; toda operação é
// restrita ao dono (usuarioId): esquema de outra conta responde como inexistente.
import { and, asc, desc, eq, max } from "drizzle-orm";
import { db, type Transacao } from "./db";
import { anotacao, desenho, esquema, jogador, variacao, zona } from "./db/schema";
import {
  ErroValidacao,
  exigirExcluivel,
  exigirPersonalizada,
  isoUtc,
  NaoEncontrado,
  TIMES,
  validarEsquema,
  validarListaDeVariacoes,
  validarVariacao,
  paraPayload,
  variacaoDaSituacao,
  variacoesDaFormacao,
  variacoesIniciais,
  type VariacaoNova,
} from "./regras";
import type { EsquemaIn, VariacaoIn } from "./validacao";

export { ErroValidacao, NaoEncontrado };

export type Tipo = (typeof esquema.$inferSelect)["tipo"];
type Time = (typeof TIMES)[number];

async function inserirConteudo(tx: Transacao, variacaoId: number, v: VariacaoNova) {
  const ordenar = <T>(itens: T[]) =>
    itens.map((item, ordem) => ({ ...item, variacao_id: variacaoId, ordem }));
  if (v.jogadores.length) {
    await tx.insert(jogador).values(v.jogadores.map((j) => ({ ...j, variacao_id: variacaoId })));
  }
  if (v.desenhos.length) await tx.insert(desenho).values(ordenar(v.desenhos));
  if (v.zonas.length) await tx.insert(zona).values(ordenar(v.zonas));
  if (v.anotacoes.length) await tx.insert(anotacao).values(ordenar(v.anotacoes));
}

async function gravarVariacoes(tx: Transacao, esquemaId: number, variacoes: VariacaoNova[]) {
  for (const [ordem, v] of variacoes.entries()) {
    const [{ id }] = await tx
      .insert(variacao)
      .values({
        esquema_id: esquemaId,
        chave: v.chave,
        nome: v.nome,
        ordem,
        bola_x: v.bola_x,
        bola_y: v.bola_y,
        etapas: v.etapas,
      })
      .returning({ id: variacao.id });
    await inserirConteudo(tx, id, v);
  }
}

const COLUNAS_JOGADOR = {
  time: true,
  numero: true,
  papel: true,
  arquetipo: true,
  nome: true,
  em_campo: true,
  x: true,
  y: true,
} as const;
const COLUNAS_DESENHO = { tipo: true, x1: true, y1: true, x2: true, y2: true, pontos: true } as const;
const COLUNAS_ZONA = { time: true, x: true, y: true, largura: true, altura: true } as const;
const COLUNAS_ANOTACAO = { texto: true, x: true, y: true } as const;

const COM_VARIACOES = {
  variacoes: {
    orderBy: [asc(variacao.ordem), asc(variacao.id)],
    with: {
      jogadores: { columns: COLUNAS_JOGADOR, orderBy: [asc(jogador.time), asc(jogador.numero)] },
      desenhos: { columns: COLUNAS_DESENHO, orderBy: [asc(desenho.ordem), asc(desenho.id)] },
      zonas: { columns: COLUNAS_ZONA, orderBy: [asc(zona.ordem), asc(zona.id)] },
      anotacoes: { columns: COLUNAS_ANOTACAO, orderBy: [asc(anotacao.ordem), asc(anotacao.id)] },
    },
  },
};

type EsquemaLido = NonNullable<Awaited<ReturnType<typeof lerEsquema>>>;

const doDono = (usuarioId: number, esquemaId: number) =>
  and(eq(esquema.id, esquemaId), eq(esquema.usuario_id, usuarioId));

function lerEsquema(usuarioId: number, esquemaId: number) {
  return db.query.esquema.findFirst({ where: doDono(usuarioId, esquemaId), with: COM_VARIACOES });
}

function montarEsquema(e: EsquemaLido) {
  return {
    id: e.id,
    nome: e.nome,
    formacao: e.formacao,
    tipo: e.tipo,
    anotacoes: e.anotacoes,
    pro_clubs: e.pro_clubs,
    criado_em: isoUtc(e.criado_em),
    variacoes: e.variacoes.map((v) => {
      const doTime = (time: Time) =>
        v.jogadores
          .filter((j) => j.time === time)
          .map(({ numero, papel, arquetipo, nome, em_campo, x, y }) => ({ numero, papel, arquetipo, nome, em_campo, x, y }));
      return {
        id: v.id,
        chave: v.chave,
        nome: v.nome,
        bola: { x: v.bola_x, y: v.bola_y },
        casa: doTime("casa"),
        visitante: doTime("visitante"),
        desenhos: v.desenhos,
        zonas: v.zonas,
        anotacoes: v.anotacoes,
        etapas: v.etapas,
      };
    }),
  };
}

export type Esquema = ReturnType<typeof montarEsquema>;

export async function obterEsquema(usuarioId: number, esquemaId: number): Promise<Esquema> {
  const e = await lerEsquema(usuarioId, esquemaId);
  if (!e) throw new NaoEncontrado(`Esquema ${esquemaId} não encontrado.`);
  return montarEsquema(e);
}

/** Lista os esquemas com todas as variações, para o cliente desenhar o campo. */
export async function listarEsquemas(usuarioId: number, tipo: Tipo | null): Promise<Esquema[]> {
  const esquemas = await db.query.esquema.findMany({
    where: and(eq(esquema.usuario_id, usuarioId), tipo ? eq(esquema.tipo, tipo) : undefined),
    orderBy: [desc(esquema.criado_em), desc(esquema.id)],
    with: COM_VARIACOES,
  });
  return esquemas.map(montarEsquema);
}

export async function criarEsquema(usuarioId: number, payload: EsquemaIn): Promise<Esquema> {
  const dados = validarEsquema(payload);
  const variacoes =
    payload.variacoes === null
      ? variacoesIniciais(dados.formacao)
      : validarListaDeVariacoes(payload.variacoes);

  const id = await db.transaction(async (tx) => {
    const [{ id }] = await tx
      .insert(esquema)
      .values({ ...dados, usuario_id: usuarioId })
      .returning({ id: esquema.id });
    await gravarVariacoes(tx, id, variacoes);
    return id;
  });
  return obterEsquema(usuarioId, id);
}

async function exigirExistente(tx: Transacao, usuarioId: number, esquemaId: number) {
  const linha = await tx.query.esquema.findFirst({
    where: doDono(usuarioId, esquemaId),
    columns: { formacao: true },
  });
  if (!linha) throw new NaoEncontrado(`Esquema ${esquemaId} não encontrado.`);
  return linha;
}

/** Substitui os dados do esquema; regrava as variações se a formação mudar. */
export async function atualizarEsquema(
  usuarioId: number,
  esquemaId: number,
  payload: EsquemaIn,
): Promise<Esquema> {
  const dados = validarEsquema(payload);
  let variacoes = payload.variacoes === null ? null : validarListaDeVariacoes(payload.variacoes);

  await db.transaction(async (tx) => {
    const atual = await exigirExistente(tx, usuarioId, esquemaId);
    // criado_em não entra no UPDATE: o valor original é preservado.
    await tx.update(esquema).set(dados).where(eq(esquema.id, esquemaId));
    if (variacoes === null && dados.formacao !== atual.formacao) {
      const customs = await tx.query.variacao.findMany({
        where: and(eq(variacao.esquema_id, esquemaId), eq(variacao.chave, "custom")),
        columns: { nome: true },
        orderBy: [asc(variacao.ordem), asc(variacao.id)],
      });
      variacoes = variacoesDaFormacao(dados.formacao, customs.map((c) => c.nome));
      // A formação reposiciona os times, mas arquétipo e nome são do jogador: sem isto se perderiam.
      const antigos = await tx.query.variacao.findFirst({
        where: and(eq(variacao.esquema_id, esquemaId), eq(variacao.chave, "padrao")),
        with: { jogadores: { columns: { time: true, numero: true, arquetipo: true, nome: true } } },
      });
      const porJogador = new Map(
        (antigos?.jogadores ?? []).filter((j) => j.arquetipo || j.nome).map((j) => [`${j.time}:${j.numero}`, j]),
      );
      if (porJogador.size) {
        for (const v of variacoes) {
          for (const j of v.jogadores) {
            const antigo = porJogador.get(`${j.time}:${j.numero}`);
            j.arquetipo = antigo?.arquetipo ?? null;
            j.nome = antigo?.nome ?? null;
          }
        }
      }
    }
    if (variacoes !== null) {
      await tx.delete(variacao).where(eq(variacao.esquema_id, esquemaId));
      await gravarVariacoes(tx, esquemaId, variacoes);
    }
  });
  return obterEsquema(usuarioId, esquemaId);
}

export async function excluirEsquema(usuarioId: number, esquemaId: number): Promise<void> {
  await db.transaction(async (tx) => {
    await exigirExistente(tx, usuarioId, esquemaId);
    // Variações e o que pende delas caem pelo ON DELETE CASCADE.
    await tx.delete(esquema).where(eq(esquema.id, esquemaId));
  });
}

export async function duplicarEsquema(usuarioId: number, esquemaId: number): Promise<Esquema> {
  const original = await obterEsquema(usuarioId, esquemaId);
  const variacoes: VariacaoNova[] = original.variacoes.map((v) => ({
    chave: v.chave,
    nome: v.nome,
    jogadores: TIMES.flatMap((time) => v[time].map((j) => ({ ...j, time }))),
    bola_x: v.bola.x,
    bola_y: v.bola.y,
    desenhos: v.desenhos,
    zonas: v.zonas,
    anotacoes: v.anotacoes,
    etapas: v.etapas,
  }));
  const id = await db.transaction(async (tx) => {
    const [{ id }] = await tx
      .insert(esquema)
      .values({
        usuario_id: usuarioId,
        nome: `Cópia de ${original.nome}`,
        formacao: original.formacao,
        tipo: original.tipo,
        anotacoes: original.anotacoes,
      })
      .returning({ id: esquema.id });
    await gravarVariacoes(tx, id, variacoes);
    return id;
  });
  return obterEsquema(usuarioId, id);
}

async function exigirVariacao(tx: Transacao, esquemaId: number, variacaoId: number) {
  const linha = await tx.query.variacao.findFirst({ where: eq(variacao.id, variacaoId) });
  if (!linha || linha.esquema_id !== esquemaId) {
    throw new NaoEncontrado(`Variação ${variacaoId} não encontrada no esquema ${esquemaId}.`);
  }
  return linha;
}

/**
 * Adiciona uma variação personalizada. Com `situacao`, parte da bola parada correspondente;
 * sem jogadores no payload nem situação, copia o Padrão.
 */
export async function criarVariacao(
  usuarioId: number,
  esquemaId: number,
  payload: VariacaoIn,
): Promise<Esquema> {
  let dados = validarVariacao(payload);
  exigirPersonalizada(dados);

  await db.transaction(async (tx) => {
    const dono = await exigirExistente(tx, usuarioId, esquemaId);
    if (payload.situacao) {
      dados = validarVariacao({
        ...payload,
        ...paraPayload(variacaoDaSituacao(dono.formacao, dados.nome, payload.situacao)),
      });
    }
    if (!dados.jogadores.length) {
      const padrao = await tx.query.variacao.findFirst({
        where: and(eq(variacao.esquema_id, esquemaId), eq(variacao.chave, "padrao")),
        with: {
          jogadores: { columns: COLUNAS_JOGADOR },
          desenhos: { columns: COLUNAS_DESENHO, orderBy: [asc(desenho.ordem), asc(desenho.id)] },
          zonas: { columns: COLUNAS_ZONA, orderBy: [asc(zona.ordem), asc(zona.id)] },
          anotacoes: { columns: COLUNAS_ANOTACAO, orderBy: [asc(anotacao.ordem), asc(anotacao.id)] },
        },
      });
      if (padrao) {
        Object.assign(dados, {
          jogadores: padrao.jogadores,
          bola_x: padrao.bola_x,
          bola_y: padrao.bola_y,
          desenhos: padrao.desenhos,
          zonas: padrao.zonas,
          anotacoes: padrao.anotacoes,
        });
      }
    }
    const [{ proxima }] = await tx
      .select({ proxima: max(variacao.ordem) })
      .from(variacao)
      .where(eq(variacao.esquema_id, esquemaId));
    const [{ id }] = await tx
      .insert(variacao)
      .values({
        esquema_id: esquemaId,
        chave: "custom",
        nome: dados.nome,
        ordem: (proxima ?? -1) + 1,
        bola_x: dados.bola_x,
        bola_y: dados.bola_y,
        etapas: dados.etapas,
      })
      .returning({ id: variacao.id });
    await inserirConteudo(tx, id, dados);
  });
  return obterEsquema(usuarioId, esquemaId);
}

/** Substitui a variação inteira. A chave de uma variação fixa não muda. */
export async function atualizarVariacao(
  usuarioId: number,
  esquemaId: number,
  variacaoId: number,
  payload: VariacaoIn,
): Promise<Esquema> {
  await db.transaction(async (tx) => {
    await exigirExistente(tx, usuarioId, esquemaId);
    const linha = await exigirVariacao(tx, esquemaId, variacaoId);
    const dados = validarVariacao({ ...payload, chave: linha.chave });
    await tx
      .update(variacao)
      .set({ nome: dados.nome, bola_x: dados.bola_x, bola_y: dados.bola_y, etapas: dados.etapas })
      .where(eq(variacao.id, variacaoId));
    for (const tabela of [jogador, desenho, zona, anotacao]) {
      await tx.delete(tabela).where(eq(tabela.variacao_id, variacaoId));
    }
    await inserirConteudo(tx, variacaoId, dados);
  });
  return obterEsquema(usuarioId, esquemaId);
}

export async function excluirVariacao(usuarioId: number, esquemaId: number, variacaoId: number): Promise<void> {
  await db.transaction(async (tx) => {
    await exigirExistente(tx, usuarioId, esquemaId);
    const linha = await exigirVariacao(tx, esquemaId, variacaoId);
    exigirExcluivel(linha.chave);
    await tx.delete(variacao).where(eq(variacao.id, variacaoId));
  });
}
