// Regras de negócio sem banco: validação do payload e geração das variações. Usadas pelo
// servidor (esquemas.ts) e pelo modo local da conta free, que roda tudo no navegador.
import type { anotacao, desenho, jogador, variacao, zona } from "./db/schema";
import { ARQUETIPOS, MAX_ETAPAS, TIMES } from "./dominio";
import { bolaDaSituacao, timeDaSituacao, type Situacao } from "./situacoes";
import * as formacaoMod from "./formacao";
import { ErroValidacao, type EsquemaIn, type EtapaIn, type JogadorIn, type VariacaoIn } from "./validacao";

export { ErroValidacao };

export class NaoEncontrado extends Error {}

type Chave = (typeof variacao.$inferSelect)["chave"];
type Time = (typeof TIMES)[number];

export { TIMES };
/** Só o Padrão é fixo; o resto nasce de uma situação escolhida na criação. */
export const CHAVES_FIXAS = ["padrao"] as const;
const NOMES_FIXOS: Record<string, string> = {
  padrao: "Padrão",
  ofensivo: "Ofensivo",
  defensivo: "Defensivo",
};
const MAX_EM_CAMPO = 11;
const BOLA_PADRAO = { x: 50, y: 50 };
const MAX_TEXTO_ANOTACAO = 40;
const ZONA_MIN_LARGURA = 2.0;
const ZONA_MIN_ALTURA = 2.5;

export type JogadorNovo = Omit<typeof jogador.$inferInsert, "id" | "variacao_id">;
type DesenhoNovo = Omit<typeof desenho.$inferInsert, "id" | "variacao_id" | "ordem">;
type ZonaNova = Omit<typeof zona.$inferInsert, "id" | "variacao_id" | "ordem">;
type AnotacaoNova = Omit<typeof anotacao.$inferInsert, "id" | "variacao_id" | "ordem">;

export type VariacaoNova = {
  chave: Chave;
  nome: string;
  jogadores: JogadorNovo[];
  bola_x: number;
  bola_y: number;
  desenhos: DesenhoNovo[];
  zonas: ZonaNova[];
  anotacoes: AnotacaoNova[];
  etapas: EtapaIn[];
};

// Mesmo formato do isoformat(timespec="seconds") do MVP: 2026-09-05T20:00:00+00:00.
export const isoUtc = (data: Date) => data.toISOString().slice(0, 19) + "+00:00";

function textoObrigatorio(valor: string | null | undefined, campo: string): string {
  if (typeof valor !== "string" || !valor.trim()) {
    throw new ErroValidacao(`O campo '${campo}' é obrigatório.`);
  }
  return valor.trim();
}

/** Arquétipo vazio vira null; fora da lista do jogo é recusado. */
function validarArquetipo(valor: string | null | undefined, numero: number): string | null {
  const texto = (valor ?? "").trim();
  if (!texto) return null;
  if (!(ARQUETIPOS as readonly string[]).includes(texto)) {
    throw new ErroValidacao(`O arquétipo '${texto}' do jogador ${numero} não existe no Pro Clubs.`);
  }
  return texto;
}

function validarJogadores(jogadores: JogadorIn[], time: Time): JogadorNovo[] {
  const normalizados = jogadores.map((j) => {
    let x: number | null = null;
    let y: number | null = null;
    if (j.em_campo) {
      for (const eixo of ["x", "y"] as const) {
        if (j[eixo] === null) {
          throw new ErroValidacao(
            `A coordenada '${eixo}' do jogador ${j.numero} deve estar entre 0 e 100.`,
          );
        }
      }
      x = j.x;
      y = j.y;
    }
    return {
      time,
      numero: j.numero,
      papel: textoObrigatorio(j.papel, "papel"),
      arquetipo: validarArquetipo(j.arquetipo, j.numero),
      nome: j.nome?.trim() || null,
      em_campo: j.em_campo,
      x,
      y,
    };
  });

  const numeros = normalizados.map((j) => j.numero);
  if (new Set(numeros).size !== numeros.length) {
    throw new ErroValidacao(`Os números do time '${time}' não podem se repetir.`);
  }
  const emCampo = normalizados.filter((j) => j.em_campo).length;
  if (emCampo > MAX_EM_CAMPO) {
    throw new ErroValidacao(
      `O time '${time}' tem ${emCampo} jogadores em campo; o máximo é ${MAX_EM_CAMPO}.`,
    );
  }
  return normalizados.sort((a, b) => a.numero - b.numero);
}

function validarZonas(zonas: VariacaoIn["zonas"]): ZonaNova[] {
  for (const z of zonas) {
    if (z.largura < ZONA_MIN_LARGURA) {
      throw new ErroValidacao("A largura da zona deve ser ao menos 2.0.");
    }
    if (z.altura < ZONA_MIN_ALTURA) {
      throw new ErroValidacao("A altura da zona deve ser ao menos 2.5.");
    }
    if (z.x + z.largura > 100 || z.y + z.altura > 100) {
      throw new ErroValidacao("A zona ultrapassa o limite do campo.");
    }
  }
  return zonas;
}

function validarAnotacoes(anotacoes: VariacaoIn["anotacoes"]): AnotacaoNova[] {
  return anotacoes.map((a) => {
    const texto = textoObrigatorio(a.texto, "texto");
    if (texto.length > MAX_TEXTO_ANOTACAO) {
      throw new ErroValidacao(
        `A anotação deve ter no máximo ${MAX_TEXTO_ANOTACAO} caracteres.`,
      );
    }
    return { texto, x: a.x, y: a.y };
  });
}

/** Etapas depois do início: cada posição é de um jogador que está em campo na variação. */
function validarEtapas(etapas: EtapaIn[], jogadores: JogadorNovo[]): EtapaIn[] {
  if (etapas.length > MAX_ETAPAS - 1) {
    throw new ErroValidacao(`A jogada tem no máximo ${MAX_ETAPAS} etapas, contando o início.`);
  }
  const emCampo = new Set(jogadores.filter((j) => j.em_campo).map((j) => `${j.time}:${j.numero}`));
  return etapas.map((etapa, i) => {
    const posicionados = new Set<string>();
    for (const p of etapa.posicoes) {
      const chave = `${p.time}:${p.numero}`;
      if (!emCampo.has(chave)) {
        throw new ErroValidacao(`A etapa ${i + 1} posiciona o jogador ${p.numero} (${p.time}), que não está em campo.`);
      }
      if (posicionados.has(chave)) {
        throw new ErroValidacao(`A etapa ${i + 1} posiciona o jogador ${p.numero} (${p.time}) duas vezes.`);
      }
      posicionados.add(chave);
    }
    return {
      bola: etapa.bola,
      posicoes: etapa.posicoes,
      desenhos: etapa.desenhos,
      zonas: validarZonas(etapa.zonas),
      anotacoes: validarAnotacoes(etapa.anotacoes),
    };
  });
}

export function validarVariacao(payload: VariacaoIn): VariacaoNova {
  const nome = textoObrigatorio(payload.nome || NOMES_FIXOS[payload.chave], "nome");
  const jogadores = TIMES.flatMap((time) => validarJogadores(payload[time], time));
  const bola = payload.bola ?? BOLA_PADRAO;
  return {
    chave: payload.chave,
    nome,
    jogadores,
    bola_x: bola.x,
    bola_y: bola.y,
    desenhos: payload.desenhos,
    zonas: validarZonas(payload.zonas),
    anotacoes: validarAnotacoes(payload.anotacoes),
    etapas: validarEtapas(payload.etapas, jogadores),
  };
}

export function validarEsquema(payload: EsquemaIn) {
  const nome = textoObrigatorio(payload.nome, "nome");
  const formacao = textoObrigatorio(payload.formacao, "formacao");
  try {
    formacaoMod.analisar(formacao);
  } catch (e) {
    if (e instanceof formacaoMod.FormacaoInvalida) throw new ErroValidacao(e.message);
    throw e;
  }
  return { nome, formacao, tipo: payload.tipo, anotacoes: payload.anotacoes, pro_clubs: payload.pro_clubs };
}

/** Exige o Padrão, único, mais quantas custom de nomes distintos. */
export function validarListaDeVariacoes(variacoes: VariacaoIn[]): VariacaoNova[] {
  if (!variacoes.length) {
    throw new ErroValidacao("O esquema deve ter ao menos uma variação.");
  }
  const validadas = variacoes.map(validarVariacao);
  for (const fixa of CHAVES_FIXAS) {
    const quantas = validadas.filter((v) => v.chave === fixa).length;
    if (quantas === 0) {
      throw new ErroValidacao(`Falta a variação '${NOMES_FIXOS[fixa]}', que é obrigatória.`);
    }
    if (quantas > 1) {
      throw new ErroValidacao(
        `A variação '${NOMES_FIXOS[fixa]}' aparece ${quantas} vezes; deve ser única.`,
      );
    }
  }
  const nomesCustom = validadas.filter((v) => v.chave === "custom").map((v) => v.nome);
  if (new Set(nomesCustom).size !== nomesCustom.length) {
    throw new ErroValidacao("Duas variações personalizadas não podem ter o mesmo nome.");
  }
  return validadas;
}

/** A variação Padrão, com os dois times na formação do esquema. */
export function variacoesIniciais(textoFormacao: string): VariacaoNova[] {
  const bases = {
    casa: formacaoMod.gerarTime(textoFormacao),
    visitante: formacaoMod.gerarTime(textoFormacao, true),
  };
  return CHAVES_FIXAS.map((chave) => ({
    chave,
    nome: NOMES_FIXOS[chave],
    jogadores: TIMES.flatMap((time) =>
      formacaoMod
        .aplicarDeslocamento(bases[time], chave, time === "visitante")
        .map((j) => ({ ...j, time, em_campo: true, arquetipo: null })),
    ),
    bola_x: BOLA_PADRAO.x,
    bola_y: BOLA_PADRAO.y,
    desenhos: [],
    zonas: [],
    anotacoes: [],
    // Formação nova reposiciona todo mundo: etapas antigas não teriam mais sentido.
    etapas: [],
  }));
}

/**
 * Variação personalizada partindo de uma situação de bola parada.
 *
 * O escanteio posiciona a casa no campo de ataque e deixa o adversário fora de campo: quem
 * quiser marcação adiciona o time pela barra lateral. A personalizada não gera ninguém: sai
 * sem jogadores para quem cria a variação copiar o Padrão como ele está, inclusive com as
 * exclusões feitas nele.
 */
export function variacaoDaSituacao(
  textoFormacao: string,
  nome: string,
  situacao: Situacao,
): VariacaoNova {
  const casa =
    situacao === "personalizada"
      ? []
      : timeDaSituacao(textoFormacao, situacao).map((j) => ({
          ...j,
          time: "casa" as Time,
          em_campo: true,
          arquetipo: null,
        }));
  const bola = bolaDaSituacao(situacao) ?? BOLA_PADRAO;
  return {
    chave: "custom",
    nome: textoObrigatorio(nome, "nome"),
    jogadores: casa,
    bola_x: bola.x,
    bola_y: bola.y,
    desenhos: [],
    zonas: [],
    anotacoes: [],
    etapas: [],
  };
}

/** As variações da formação nova; as personalizadas mantêm o nome e recebem o Padrão. */
export function variacoesDaFormacao(textoFormacao: string, nomesCustom: string[]): VariacaoNova[] {
  const variacoes = variacoesIniciais(textoFormacao);
  const padrao = variacoes.find((v) => v.chave === "padrao")!;
  return [
    ...variacoes,
    ...nomesCustom.map((nome) => ({
      ...padrao,
      chave: "custom" as const,
      nome,
      jogadores: padrao.jogadores.map((j) => ({ ...j })),
    })),
  ];
}

/** VariacaoNova de volta ao formato do payload, para revalidar por um caminho só. */
export function paraPayload(v: VariacaoNova) {
  const doTime = (time: Time) =>
    v.jogadores
      .filter((j) => j.time === time)
      .map((j) => ({
        numero: j.numero,
        papel: j.papel,
        arquetipo: j.arquetipo ?? null,
        nome: j.nome ?? null,
        em_campo: j.em_campo ?? true,
        x: j.x ?? null,
        y: j.y ?? null,
      }));
  return {
    casa: doTime("casa"),
    visitante: doTime("visitante"),
    bola: { x: v.bola_x, y: v.bola_y },
    desenhos: v.desenhos.map((d) => ({ ...d, pontos: d.pontos ?? null })),
    zonas: v.zonas,
    anotacoes: v.anotacoes,
    etapas: v.etapas,
  };
}

export function exigirPersonalizada(dados: VariacaoNova) {
  if (dados.chave !== "custom") {
    throw new ErroValidacao("Só é possível adicionar variação personalizada; as fixas já existem.");
  }
}

export function exigirExcluivel(chave: Chave) {
  if (chave !== "custom") {
    throw new ErroValidacao("As variações Padrão, Ofensivo e Defensivo não podem ser excluídas.");
  }
}
