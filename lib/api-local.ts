// Conta free: o quadro funciona inteiro, mas nada vai ao servidor. Mesma interface da API,
// com uma tática em memória que some ao recarregar a página. As regras são as do servidor.
import type { ApiQuadro } from "./api";
import { TIMES } from "./dominio";
import type { Esquema } from "./esquemas";
import {
  exigirExcluivel,
  exigirPersonalizada,
  paraPayload,
  isoUtc,
  NaoEncontrado,
  validarEsquema,
  validarVariacao,
  variacaoDaSituacao,
  variacoesDaFormacao,
  variacoesIniciais,
  type VariacaoNova,
} from "./regras";
import { EsquemaIn, VariacaoIn, validarForma } from "./validacao";

export const MENSAGEM_UMA_TATICA =
  "Na conta free você trabalha em uma tática por vez. Planos ilimitados são da conta premium.";
export const MENSAGEM_SALVAR = "Na conta free nada fica salvo. Salvar planos é da conta premium.";

type Variacao = Esquema["variacoes"][number];

export function criarApiLocal(): ApiQuadro {
  let atual: Esquema | null = null;
  let proximoId = 1;

  const paraVariacao = (v: VariacaoNova): Variacao => {
    const doTime = (time: "casa" | "visitante") =>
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
      id: proximoId++,
      chave: v.chave,
      nome: v.nome,
      bola: { x: v.bola_x, y: v.bola_y },
      casa: doTime("casa"),
      visitante: doTime("visitante"),
      desenhos: v.desenhos.map(({ tipo, x1, y1, x2, y2, pontos }) => ({ tipo, x1, y1, x2, y2, pontos: pontos ?? null })),
      zonas: v.zonas.map(({ time, x, y, largura, altura }) => ({ time, x, y, largura, altura })),
      anotacoes: v.anotacoes.map(({ texto, x, y }) => ({ texto, x, y })),
      etapas: v.etapas,
    };
  };

  // O quadro trata as respostas como imutáveis; a tática guardada aqui não pode vazar.
  const copia = () => structuredClone(atual!);

  function exigir(id: number): Esquema {
    if (!atual || atual.id !== id) throw new NaoEncontrado(`Esquema ${id} não encontrado.`);
    return atual;
  }

  function exigirVariacao(esquema: Esquema, variacaoId: number): Variacao {
    const v = esquema.variacoes.find((x) => x.id === variacaoId);
    if (!v) throw new NaoEncontrado(`Variação ${variacaoId} não encontrada no esquema ${esquema.id}.`);
    return v;
  }

  return {
    async listarEsquemas(tipo) {
      return atual && (!tipo || atual.tipo === tipo) ? [copia()] : [];
    },
    async obterEsquema(id) {
      exigir(id);
      return copia();
    },
    async criarEsquema(dados) {
      if (atual) throw new Error(MENSAGEM_UMA_TATICA);
      const validado = validarEsquema(validarForma(EsquemaIn, dados));
      atual = {
        id: proximoId++,
        ...validado,
        criado_em: isoUtc(new Date()),
        variacoes: variacoesIniciais(validado.formacao).map(paraVariacao),
      };
      return copia();
    },
    async atualizarEsquema(id, dados) {
      const esquema = exigir(id);
      const validado = validarEsquema(validarForma(EsquemaIn, dados));
      if (validado.formacao !== esquema.formacao) {
        const nomesCustom = esquema.variacoes.filter((v) => v.chave === "custom").map((v) => v.nome);
        // A formação reposiciona os times, mas arquétipo e nome são do jogador: sem isto se perderiam.
        const padrao = esquema.variacoes.find((v) => v.chave === "padrao");
        const porJogador = new Map(
          TIMES.flatMap((time) =>
            (padrao?.[time] ?? [])
              .filter((j) => j.arquetipo || j.nome)
              .map((j) => [`${time}:${j.numero}`, j] as const),
          ),
        );
        esquema.variacoes = variacoesDaFormacao(validado.formacao, nomesCustom).map((v) => {
          const nova = paraVariacao(v);
          for (const time of TIMES) {
            for (const j of nova[time]) {
              const antigo = porJogador.get(`${time}:${j.numero}`);
              j.arquetipo = antigo?.arquetipo ?? null;
              j.nome = antigo?.nome ?? null;
            }
          }
          return nova;
        });
      }
      Object.assign(esquema, validado);
      return copia();
    },
    async excluirEsquema(id) {
      exigir(id);
      atual = null;
      return null;
    },
    async duplicarEsquema(id) {
      exigir(id);
      throw new Error(MENSAGEM_UMA_TATICA);
    },
    async criarVariacao(id, dados) {
      const esquema = exigir(id);
      const payload = validarForma(VariacaoIn, dados);
      let nova = validarVariacao(payload);
      exigirPersonalizada(nova);
      if (payload.situacao) {
        nova = validarVariacao({
          ...payload,
          ...paraPayload(variacaoDaSituacao(esquema.formacao, nova.nome, payload.situacao)),
        });
      }
      const variacao = paraVariacao(nova);
      const padrao = esquema.variacoes.find((v) => v.chave === "padrao");
      if (!variacao.casa.length && !variacao.visitante.length && padrao) {
        const { casa, visitante, bola, desenhos, zonas, anotacoes } = structuredClone(padrao);
        Object.assign(variacao, { casa, visitante, bola, desenhos, zonas, anotacoes });
      }
      esquema.variacoes.push(variacao);
      return copia();
    },
    async atualizarVariacao() {
      throw new Error(MENSAGEM_SALVAR);
    },
    async excluirVariacao(id, variacaoId) {
      const esquema = exigir(id);
      exigirExcluivel(exigirVariacao(esquema, variacaoId).chave);
      esquema.variacoes = esquema.variacoes.filter((v) => v.id !== variacaoId);
      return null;
    },
  };
}
