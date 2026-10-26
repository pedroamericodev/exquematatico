// O quadro sem servidor: mesma interface da API, com as regras do servidor rodando no navegador.
// Conta free: uma tática em memória, que some ao recarregar a página. Sem banco (deploy sem
// DATABASE_URL): várias táticas, gravadas no armazenamento recebido (localStorage).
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
export const MENSAGEM_ARMAZENAMENTO = "Não foi possível salvar neste navegador.";
export const CHAVE_ARMAZENAMENTO = "exquematatico:esquemas";

type Variacao = Esquema["variacoes"][number];
type Armazenamento = Pick<Storage, "getItem" | "setItem">;

export function criarApiLocal(armazenamento?: Armazenamento): ApiQuadro {
  let esquemas = carregar();
  let proximoId = Math.max(0, ...esquemas.flatMap((e) => [e.id, ...e.variacoes.map((v) => v.id)])) + 1;

  function carregar(): Esquema[] {
    if (!armazenamento) return [];
    try {
      return JSON.parse(armazenamento.getItem(CHAVE_ARMAZENAMENTO) ?? "[]");
    } catch {
      // JSON corrompido ou armazenamento bloqueado: começa vazio; a próxima gravação avisa se falhar.
      return [];
    }
  }

  function gravar() {
    if (!armazenamento) return;
    try {
      armazenamento.setItem(CHAVE_ARMAZENAMENTO, JSON.stringify(esquemas));
    } catch {
      throw new Error(MENSAGEM_ARMAZENAMENTO);
    }
  }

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
  const copia = (esquema: Esquema) => structuredClone(esquema);

  function exigir(id: number): Esquema {
    const esquema = esquemas.find((e) => e.id === id);
    if (!esquema) throw new NaoEncontrado(`Esquema ${id} não encontrado.`);
    return esquema;
  }

  function exigirVariacao(esquema: Esquema, variacaoId: number): Variacao {
    const v = esquema.variacoes.find((x) => x.id === variacaoId);
    if (!v) throw new NaoEncontrado(`Variação ${variacaoId} não encontrada no esquema ${esquema.id}.`);
    return v;
  }

  return {
    async listarEsquemas(tipo) {
      return esquemas.filter((e) => !tipo || e.tipo === tipo).map(copia);
    },
    async obterEsquema(id) {
      return copia(exigir(id));
    },
    async criarEsquema(dados) {
      if (!armazenamento && esquemas.length) throw new Error(MENSAGEM_UMA_TATICA);
      const validado = validarEsquema(validarForma(EsquemaIn, dados));
      const novo: Esquema = {
        id: proximoId++,
        ...validado,
        criado_em: isoUtc(new Date()),
        variacoes: variacoesIniciais(validado.formacao).map(paraVariacao),
      };
      // Mais recente primeiro, como a listagem do servidor.
      esquemas.unshift(novo);
      gravar();
      return copia(novo);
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
      gravar();
      return copia(esquema);
    },
    async excluirEsquema(id) {
      exigir(id);
      esquemas = esquemas.filter((e) => e.id !== id);
      gravar();
      return null;
    },
    async duplicarEsquema(id) {
      const original = exigir(id);
      if (!armazenamento) throw new Error(MENSAGEM_UMA_TATICA);
      const duplicado = copia(original);
      duplicado.id = proximoId++;
      duplicado.nome = `Cópia de ${original.nome}`;
      duplicado.criado_em = isoUtc(new Date());
      for (const v of duplicado.variacoes) v.id = proximoId++;
      esquemas.unshift(duplicado);
      gravar();
      return copia(duplicado);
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
      gravar();
      return copia(esquema);
    },
    async atualizarVariacao(id, variacaoId, dados) {
      if (!armazenamento) throw new Error(MENSAGEM_SALVAR);
      const esquema = exigir(id);
      const atual = exigirVariacao(esquema, variacaoId);
      // A chave de uma variação fixa não muda, como no servidor.
      const nova = paraVariacao(validarVariacao({ ...validarForma(VariacaoIn, dados), chave: atual.chave }));
      esquema.variacoes = esquema.variacoes.map((v) => (v.id === variacaoId ? { ...nova, id: variacaoId } : v));
      gravar();
      return copia(esquema);
    },
    async excluirVariacao(id, variacaoId) {
      const esquema = exigir(id);
      exigirExcluivel(exigirVariacao(esquema, variacaoId).chave);
      esquema.variacoes = esquema.variacoes.filter((v) => v.id !== variacaoId);
      gravar();
      return null;
    },
  };
}
