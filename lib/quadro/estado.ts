// Estado do quadro e todas as transições. Reducer puro: nunca muta o estado recebido.
// `variacao` é a cópia de trabalho; só o Salvar a envia para a API.
import { dentroDoGramado, fixar, JOGO, limitar, type Ponto } from "../campo";
import { MAX_ETAPAS, MAX_PONTOS_LIVRE } from "../dominio";
import type { Esquema } from "../esquemas";
import { quadrosDe, sincronizar, type Quadro } from "./etapas";

type VariacaoGuardada = Esquema["variacoes"][number];
/** A variação na etapa em edição; as etapas ficam em `Estado.quadros`. */
export type Variacao = Omit<VariacaoGuardada, "etapas">;
export type Jogador = Variacao["casa"][number];
export type Time = "casa" | "visitante";
export type CamadaMarcacao = "desenhos" | "zonas" | "anotacoes";
export type Camada = Time | "bola" | CamadaMarcacao;
export type Ferramenta = "select" | "bola" | "mov" | "passe" | "livre" | "zona" | "texto";
export type Selecao = { camada: Camada; indice: number };
export type SubArrasto = "mover" | "a" | "b" | "no" | "ne" | "so" | "se";
export type Arrasto = Selecao & { sub?: SubArrasto; dx?: number; dy?: number };
export type Previa = {
  tipo: "mov" | "passe" | "livre" | "zona";
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Traço livre em curso: x e y alternados. */
  pontos?: number[];
};
/** Medidas do campo na tela que a ancoragem das setas precisa: raio em % da largura e altura/largura. */
export type Geometria = { raio: number; proporcao: number };

export const TIMES: Time[] = ["casa", "visitante"];
export const MARCACOES: CamadaMarcacao[] = ["desenhos", "zonas", "anotacoes"];
export const MAX_EM_CAMPO = 11;
const MAX_HISTORICO = 80;
const ZONA_MIN = { largura: 2, altura: 2.5 };
// Distância mínima, em % do campo, entre dois pontos capturados do traço livre.
const PASSO_LIVRE = 0.5;

type Desenho = Variacao["desenhos"][number];

/** Retângulo que contém o desenho: os pontos do traço livre, ou as duas pontas da seta. */
function caixaDo(d: Pick<Desenho, "x1" | "y1" | "x2" | "y2" | "pontos">) {
  const xs = d.pontos ? d.pontos.filter((_, i) => i % 2 === 0) : [d.x1, d.x2];
  const ys = d.pontos ? d.pontos.filter((_, i) => i % 2 === 1) : [d.y1, d.y2];
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}

function deslocarDesenho(d: Desenho, dx: number, dy: number) {
  d.x1 = fixar(d.x1 + dx);
  d.y1 = fixar(d.y1 + dy);
  d.x2 = fixar(d.x2 + dx);
  d.y2 = fixar(d.y2 + dy);
  if (d.pontos) d.pontos = d.pontos.map((c, i) => fixar(c + (i % 2 ? dy : dx)));
}

export const ehTime = (c: Camada): c is Time => c === "casa" || c === "visitante";
export const ehMarcacao = (c: Camada): c is CamadaMarcacao =>
  (MARCACOES as Camada[]).includes(c);

type Historico = Record<string, { passado: Variacao[]; futuro: Variacao[] }>;

export type Estado = {
  esquemas: Esquema[];
  carregado: boolean;
  erroCarga: string | null;
  esquemaId: number | null;
  variacaoId: number | null;
  variacao: Variacao | null;
  /** Início e etapas da jogada; `variacao` mostra `quadros[etapa]` e é sincronizada de volta. */
  quadros: Quadro[];
  etapa: number;
  selecao: Selecao | null;
  arrasto: Arrasto | null;
  fotoAnterior: Variacao | null;
  desenho: Previa | null;
  ancora: string | null;
  ferramenta: Ferramenta;
  sujo: boolean;
  persistido: string | null;
  alteracoes: number;
  historico: Historico;
  inspectorAberto: boolean;
  inspectorFixado: boolean;
  aba: "contexto" | "banco";
  /** Texto sob as fichas do campo. */
  rotulos: "arquetipo" | "papel" | "nenhum";
};

export const estadoInicial: Estado = {
  esquemas: [],
  carregado: false,
  erroCarga: null,
  esquemaId: null,
  variacaoId: null,
  variacao: null,
  quadros: [],
  etapa: 0,
  selecao: null,
  arrasto: null,
  fotoAnterior: null,
  desenho: null,
  ancora: null,
  ferramenta: "select",
  sujo: false,
  persistido: null,
  alteracoes: 0,
  historico: {},
  inspectorAberto: false,
  inspectorFixado: false,
  aba: "contexto",
  rotulos: "arquetipo",
};

export type Acao =
  | { tipo: "definir"; valores: Partial<Estado> }
  | {
      tipo: "carregado";
      esquemas: Esquema[];
      preservarSujo: boolean;
      /** Seleção a aplicar antes de escolher esquema e variação (plano recém-criado, cópia...). */
      foco?: { esquemaId: number | null; variacaoId: number | null };
      limparHistorico?: boolean;
    }
  | { tipo: "falhaCarga"; mensagem: string }
  | { tipo: "recarregado"; esquema: Esquema }
  | { tipo: "selecionarEsquema"; id: number }
  | { tipo: "selecionarVariacao"; id: number }
  | { tipo: "selecionar"; camada: Camada; indice: number }
  | { tipo: "limparSelecao" }
  | { tipo: "ferramenta"; id: Ferramenta }
  | { tipo: "alterar"; mutar: (v: Variacao) => Partial<Estado> | void }
  | { tipo: "desfazer"; direcao: "desfazer" | "refazer" }
  | { tipo: "iniciarArrasto"; arrasto: Arrasto; selecionar: boolean }
  | { tipo: "moverPonteiro"; p: Ponto; geo: Geometria }
  | { tipo: "soltar" }
  | { tipo: "iniciarDesenho"; p: Ponto; geo: Geometria }
  | { tipo: "posicionarBola"; p: Ponto }
  | { tipo: "criarNota"; texto: string; p: Ponto }
  | { tipo: "removerMarcacao" }
  | { tipo: "moverMarcacaoTeclado"; dx: number; dy: number }
  | { tipo: "cancelar" }
  | { tipo: "irParaEtapa"; indice: number }
  | { tipo: "novaEtapa" }
  | { tipo: "excluirEtapa" };

export function clonarVariacao(v: Variacao): Variacao {
  return {
    id: v.id,
    chave: v.chave,
    nome: v.nome,
    bola: { ...v.bola },
    casa: v.casa.map((j) => ({ ...j })),
    visitante: v.visitante.map((j) => ({ ...j })),
    desenhos: (v.desenhos || []).map((d) => ({ ...d })),
    zonas: (v.zonas || []).map((z) => ({ ...z })),
    anotacoes: (v.anotacoes || []).map((a) => ({ ...a })),
  };
}

export const esquemaAtual = (e: Estado) => e.esquemas.find((x) => x.id === e.esquemaId) ?? null;

export function jogadorSelecionado(e: Estado): Jogador | null {
  const s = e.selecao;
  if (!s || !e.variacao || !ehTime(s.camada)) return null;
  return e.variacao[s.camada][s.indice] ?? null;
}

function marcarSujo(e: Estado, valor: boolean): Estado {
  if (valor) return { ...e, sujo: true };
  return {
    ...e,
    sujo: false,
    alteracoes: 0,
    persistido: e.variacao ? JSON.stringify(sincronizar(e.quadros, e.etapa, e.variacao)) : null,
  };
}

/** Abre a variação guardada na etapa pedida, ou na última se essa não existe mais. */
function abrir(v: VariacaoGuardada | null | undefined, etapa: number) {
  if (!v) return { variacao: null, quadros: [], etapa: 0 };
  const quadros = quadrosDe(v);
  const indice = Math.min(etapa, quadros.length - 1);
  return { variacao: { ...clonarVariacao(v), ...structuredClone(quadros[indice]) }, quadros, etapa: indice };
}

// Desfazer vale dentro de uma etapa; criar ou excluir etapa desloca os índices e zera o da variação.
const chaveHistorico = (e: Estado) => `${e.esquemaId}::${e.variacaoId}::${e.etapa}`;

function semHistoricoDaVariacao(e: Estado): Estado["historico"] {
  const prefixo = `${e.esquemaId}::${e.variacaoId}::`;
  return Object.fromEntries(Object.entries(e.historico).filter(([chave]) => !chave.startsWith(prefixo)));
}

function empilhar(e: Estado, fotoAnterior: Variacao): Estado {
  const chave = chaveHistorico(e);
  const h = e.historico[chave] ?? { passado: [], futuro: [] };
  const historico = {
    ...e.historico,
    [chave]: { passado: [...h.passado, fotoAnterior].slice(-MAX_HISTORICO), futuro: [] },
  };
  return marcarSujo({ ...e, historico, alteracoes: e.alteracoes + 1 }, true);
}

// O estado nunca é mutado, então a variação anterior já serve de foto para o histórico.
function alterar(e: Estado, mutar: (v: Variacao) => Partial<Estado> | void): Estado {
  if (!e.variacao) return e;
  const v = structuredClone(e.variacao);
  const extra = mutar(v) ?? {};
  return empilhar({ ...e, variacao: v, ...extra }, e.variacao);
}

function selecionar(e: Estado, camada: Camada, indice: number): Estado {
  // Jogador edita no popover da própria ficha; o resto continua indo para o drawer.
  if (ehTime(camada)) return { ...e, selecao: { camada, indice } };
  return { ...e, selecao: { camada, indice }, inspectorAberto: true, aba: "contexto" };
}

function trocarFerramenta(e: Estado, id: Ferramenta): Estado {
  return { ...e, ferramenta: id, selecao: id !== "select" ? null : e.selecao };
}

export function alvoDeAncoragem(v: Variacao, x: number, y: number, geo: Geometria) {
  let melhor: { x: number; y: number; id: string } | null = null;
  let menor = geo.raio;
  for (const time of TIMES) {
    for (const j of v[time]) {
      if (!j.em_campo || j.x === null || j.y === null) continue;
      const distancia = Math.hypot(x - j.x, (y - j.y) * geo.proporcao);
      if (distancia < menor) {
        menor = distancia;
        melhor = { x: j.x, y: j.y, id: time + ":" + j.numero };
      }
    }
  }
  const bola = v.bola;
  if (Math.hypot(x - bola.x, (y - bola.y) * geo.proporcao) < menor) {
    melhor = { x: bola.x, y: bola.y, id: "bola" };
  }
  return melhor;
}

function moverArrasto(e: Estado, p: Ponto, geo: Geometria): Estado {
  const g = e.arrasto!;
  const v = structuredClone(e.variacao!);
  let ancora = e.ancora;

  if (ehTime(g.camada)) {
    const limitado = dentroDoGramado(p.x, p.y);
    v[g.camada][g.indice].x = fixar(limitado.x);
    v[g.camada][g.indice].y = fixar(limitado.y);
  } else if (g.camada === "bola") {
    const limitado = dentroDoGramado(p.x, p.y);
    v.bola = { x: fixar(limitado.x), y: fixar(limitado.y) };
  } else if (g.camada === "anotacoes") {
    const limitado = dentroDoGramado(p.x - g.dx!, p.y - g.dy!);
    v.anotacoes[g.indice].x = fixar(limitado.x);
    v.anotacoes[g.indice].y = fixar(limitado.y);
  } else if (g.camada === "desenhos") {
    const d = v.desenhos[g.indice];
    if (g.sub === "mover") {
      const caixa = caixaDo(d);
      const dx = Math.max(JOGO.x0 - caixa.x0, Math.min(JOGO.x1 - caixa.x1, p.x - g.dx! - d.x1));
      const dy = Math.max(JOGO.y0 - caixa.y0, Math.min(JOGO.y1 - caixa.y1, p.y - g.dy! - d.y1));
      deslocarDesenho(d, dx, dy);
    } else {
      const limitado = dentroDoGramado(p.x, p.y);
      const alvo = alvoDeAncoragem(e.variacao!, limitado.x, limitado.y, geo);
      const ponto = alvo ?? limitado;
      ancora = alvo ? alvo.id : null;
      if (g.sub === "a") {
        d.x1 = fixar(ponto.x);
        d.y1 = fixar(ponto.y);
      } else {
        d.x2 = fixar(ponto.x);
        d.y2 = fixar(ponto.y);
      }
    }
  } else if (g.camada === "zonas") {
    const z = v.zonas[g.indice];
    if (g.sub === "mover") {
      z.x = fixar(Math.min(JOGO.x1 - z.largura, Math.max(JOGO.x0, p.x - g.dx!)));
      z.y = fixar(Math.min(JOGO.y1 - z.altura, Math.max(JOGO.y0, p.y - g.dy!)));
    } else {
      const sub = g.sub!;
      const fixoX = sub.includes("o") ? z.x + z.largura : z.x;
      const fixoY = sub.includes("n") ? z.y + z.altura : z.y;
      const limitado = dentroDoGramado(p.x, p.y);
      const x1 = Math.min(fixoX, limitado.x);
      const x2 = Math.max(fixoX, limitado.x);
      const y1 = Math.min(fixoY, limitado.y);
      const y2 = Math.max(fixoY, limitado.y);
      z.x = fixar(x1);
      z.y = fixar(y1);
      z.largura = fixar(Math.max(ZONA_MIN.largura, x2 - x1));
      z.altura = fixar(Math.max(ZONA_MIN.altura, y2 - y1));
    }
  }
  return { ...e, variacao: v, ancora };
}

function confirmarDesenho(e: Estado): Estado {
  const d = e.desenho!;
  const base = { ...e, desenho: null, ancora: null };
  const caixa = caixaDo({ ...d, pontos: d.pontos ?? null });
  const longo = caixa.x1 - caixa.x0 > 1.2 || caixa.y1 - caixa.y0 > 1.8;
  if (!longo) return base;

  if (d.tipo === "livre") {
    const pontos = d.pontos!.map(fixar);
    const novo = alterar(base, (v) => {
      v.desenhos.push({
        tipo: "livre",
        x1: pontos[0],
        y1: pontos[1],
        x2: pontos[pontos.length - 2],
        y2: pontos[pontos.length - 1],
        pontos,
      });
    });
    // A caneta continua na mão: traço livre costuma vir em vários riscos seguidos.
    return novo;
  }

  if (d.tipo === "zona") {
    const novo = alterar(base, (v) => {
      v.zonas.push({
        time: "neutra",
        x: fixar(Math.min(d.x1, d.x2)),
        y: fixar(Math.min(d.y1, d.y2)),
        largura: fixar(Math.max(ZONA_MIN.largura, Math.abs(d.x2 - d.x1))),
        altura: fixar(Math.max(ZONA_MIN.altura, Math.abs(d.y2 - d.y1))),
      });
    });
    return selecionar(trocarFerramenta(novo, "select"), "zonas", novo.variacao!.zonas.length - 1);
  }

  const novo = alterar(base, (v) => {
    v.desenhos.push({
      tipo: d.tipo as "mov" | "passe",
      x1: fixar(d.x1),
      y1: fixar(d.y1),
      x2: fixar(d.x2),
      y2: fixar(d.y2),
      pontos: null,
    });
  });
  return selecionar(trocarFerramenta(novo, "select"), "desenhos", novo.variacao!.desenhos.length - 1);
}

/** Toda mudança na variação em edição volta para o quadro da etapa (e o elenco, para todas). */
export function reducer(e: Estado, acao: Acao): Estado {
  const novo = reduzir(e, acao);
  if (!novo.variacao || novo.variacao === e.variacao) return novo;
  return { ...novo, quadros: sincronizar(novo.quadros, novo.etapa, novo.variacao) };
}

function reduzir(e: Estado, acao: Acao): Estado {
  switch (acao.tipo) {
    case "definir":
      return { ...e, ...acao.valores };

    case "carregado": {
      const alvo = acao.foco ?? e;
      const esquema = acao.esquemas.find((x) => x.id === alvo.esquemaId) ?? acao.esquemas[0] ?? null;
      const variacao = esquema
        ? (esquema.variacoes.find((v) => v.id === alvo.variacaoId) ?? esquema.variacoes[0] ?? null)
        : null;
      const mesmaVariacao = variacao !== null && variacao.id === e.variacaoId;
      const novo: Estado = {
        ...e,
        historico: acao.limparHistorico ? {} : e.historico,
        esquemas: acao.esquemas,
        carregado: true,
        erroCarga: null,
        esquemaId: esquema?.id ?? null,
        variacaoId: variacao?.id ?? null,
      };
      if (acao.preservarSujo && mesmaVariacao && e.sujo) return novo;
      return marcarSujo({ ...novo, ...abrir(variacao, mesmaVariacao ? e.etapa : 0), selecao: null }, false);
    }

    case "falhaCarga":
      return { ...e, erroCarga: acao.mensagem };

    case "recarregado": {
      const atual = acao.esquema;
      const esquemas = e.esquemas.map((x) => (x.id === atual.id ? atual : x));
      const variacao = atual.variacoes.find((v) => v.id === e.variacaoId) ?? atual.variacoes[0] ?? null;
      return marcarSujo(
        {
          ...e,
          esquemas,
          variacaoId: variacao?.id ?? null,
          ...abrir(variacao, variacao?.id === e.variacaoId ? e.etapa : 0),
          selecao: null,
          historico: {},
        },
        false,
      );
    }

    case "selecionarEsquema": {
      if (acao.id === e.esquemaId) return e;
      const esquema = e.esquemas.find((x) => x.id === acao.id);
      if (!esquema) return e;
      const primeira = esquema.variacoes[0];
      return marcarSujo(
        {
          ...e,
          esquemaId: acao.id,
          variacaoId: primeira?.id ?? null,
          ...abrir(primeira, 0),
          selecao: null,
        },
        false,
      );
    }

    case "selecionarVariacao": {
      const v = esquemaAtual(e)?.variacoes.find((x) => x.id === acao.id);
      if (acao.id === e.variacaoId || !v) return e;
      return marcarSujo({ ...e, variacaoId: acao.id, ...abrir(v, 0), selecao: null }, false);
    }

    case "selecionar":
      return selecionar(e, acao.camada, acao.indice);

    case "limparSelecao":
      return { ...e, selecao: null, inspectorAberto: e.inspectorFixado ? e.inspectorAberto : false };

    case "ferramenta":
      return trocarFerramenta(e, acao.id);

    case "alterar":
      return alterar(e, acao.mutar);

    case "desfazer": {
      const h = e.historico[chaveHistorico(e)];
      if (!h || !e.variacao) return e;
      const desfazendo = acao.direcao === "desfazer";
      const origem = desfazendo ? h.passado : h.futuro;
      if (!origem.length) return e;
      const destino = [...(desfazendo ? h.futuro : h.passado), e.variacao];
      const restante = origem.slice(0, -1);
      const variacao = origem[origem.length - 1];
      const novo: Estado = {
        ...e,
        variacao,
        selecao: null,
        alteracoes: Math.max(0, e.alteracoes + (desfazendo ? -1 : 1)),
        historico: {
          ...e.historico,
          [chaveHistorico(e)]: desfazendo
            ? { passado: restante, futuro: destino }
            : { passado: destino, futuro: restante },
        },
      };
      return marcarSujo(novo, JSON.stringify(sincronizar(e.quadros, e.etapa, variacao)) !== e.persistido);
    }

    case "iniciarArrasto": {
      const novo = { ...e, fotoAnterior: e.variacao, arrasto: acao.arrasto };
      return acao.selecionar ? selecionar(novo, acao.arrasto.camada, acao.arrasto.indice) : novo;
    }

    case "moverPonteiro": {
      if (e.arrasto && e.variacao) return moverArrasto(e, acao.p, acao.geo);
      if (e.desenho?.tipo === "livre") {
        // O traço segue o ponteiro; só guarda ponto novo a partir de um passo mínimo e até o limite.
        const pontos = e.desenho.pontos!;
        const [ux, uy] = pontos.slice(-2);
        const longe = Math.hypot(acao.p.x - ux, (acao.p.y - uy) * acao.geo.proporcao) >= PASSO_LIVRE;
        const cabe = pontos.length < MAX_PONTOS_LIVRE * 2;
        return {
          ...e,
          desenho: { ...e.desenho, x2: acao.p.x, y2: acao.p.y, pontos: longe && cabe ? [...pontos, acao.p.x, acao.p.y] : pontos },
        };
      }
      if (e.desenho && e.variacao) {
        const seta = e.desenho.tipo === "mov" || e.desenho.tipo === "passe";
        const alvo = seta ? alvoDeAncoragem(e.variacao, acao.p.x, acao.p.y, acao.geo) : null;
        return {
          ...e,
          ancora: alvo ? alvo.id : null,
          desenho: { ...e.desenho, x2: alvo ? alvo.x : acao.p.x, y2: alvo ? alvo.y : acao.p.y },
        };
      }
      return e;
    }

    case "soltar": {
      if (e.arrasto) {
        const novo = { ...e, arrasto: null, ancora: null, fotoAnterior: null };
        // Clique sem movimento seleciona, mas não conta como alteração.
        const mudou = e.fotoAnterior && e.fotoAnterior !== e.variacao;
        return mudou ? empilhar(novo, e.fotoAnterior!) : novo;
      }
      return e.desenho ? confirmarDesenho(e) : e;
    }

    case "iniciarDesenho": {
      if (!e.variacao) return e;
      const tipo = e.ferramenta as Previa["tipo"];
      const seta = tipo === "mov" || tipo === "passe";
      const alvo = seta ? alvoDeAncoragem(e.variacao, acao.p.x, acao.p.y, acao.geo) : null;
      const inicio = alvo ?? acao.p;
      return {
        ...e,
        ancora: alvo ? alvo.id : null,
        desenho: {
          tipo,
          x1: inicio.x,
          y1: inicio.y,
          x2: inicio.x,
          y2: inicio.y,
          ...(tipo === "livre" ? { pontos: [inicio.x, inicio.y] } : {}),
        },
      };
    }

    case "posicionarBola": {
      const limitado = dentroDoGramado(acao.p.x, acao.p.y);
      const novo = alterar(e, (v) => {
        v.bola = { x: fixar(limitado.x), y: fixar(limitado.y) };
      });
      return selecionar(trocarFerramenta(novo, "select"), "bola", 0);
    }

    case "criarNota": {
      const limitado = dentroDoGramado(acao.p.x, acao.p.y);
      const novo = alterar(e, (v) => {
        v.anotacoes.push({ texto: acao.texto.trim().slice(0, 40), x: fixar(limitado.x), y: fixar(limitado.y) });
      });
      return selecionar(trocarFerramenta(novo, "select"), "anotacoes", novo.variacao!.anotacoes.length - 1);
    }

    case "removerMarcacao": {
      const s = e.selecao;
      if (!s || !ehMarcacao(s.camada)) return e;
      const camada = s.camada;
      return alterar(e, (v) => {
        v[camada].splice(s.indice, 1);
        return { selecao: null };
      });
    }

    case "moverMarcacaoTeclado": {
      const s = e.selecao;
      if (!s || !e.variacao || !ehMarcacao(s.camada) || !e.variacao[s.camada][s.indice]) return e;
      const { dx, dy } = acao;
      const camada = s.camada;
      return alterar(e, (v) => {
        if (camada === "desenhos") {
          const d = v.desenhos[s.indice];
          const c = caixaDo(d);
          if (c.x0 + dx >= 0 && c.x1 + dx <= 100 && c.y0 + dy >= 0 && c.y1 + dy <= 100) deslocarDesenho(d, dx, dy);
        } else if (camada === "zonas") {
          const z = v.zonas[s.indice];
          z.x = fixar(limitar(z.x + dx, 0, 100 - z.largura));
          z.y = fixar(limitar(z.y + dy, 0, 100 - z.altura));
        } else {
          const a = v.anotacoes[s.indice];
          const p = dentroDoGramado(a.x + dx, a.y + dy);
          a.x = fixar(p.x);
          a.y = fixar(p.y);
        }
        return { selecao: { camada, indice: s.indice } };
      });
    }

    case "cancelar":
      return trocarFerramenta({ ...e, desenho: null, selecao: null }, "select");

    case "irParaEtapa": {
      if (!e.variacao || acao.indice === e.etapa || !e.quadros[acao.indice]) return e;
      return {
        ...e,
        etapa: acao.indice,
        variacao: { ...e.variacao, ...structuredClone(e.quadros[acao.indice]) },
        selecao: null,
        arrasto: null,
        desenho: null,
        ancora: null,
      };
    }

    case "novaEtapa": {
      if (!e.variacao || e.quadros.length >= MAX_ETAPAS) return e;
      // Parte das posições desta etapa; setas, zonas e notas são de cada etapa.
      const nova: Quadro = { ...structuredClone(e.quadros[e.etapa]), desenhos: [], zonas: [], anotacoes: [] };
      const etapa = e.etapa + 1;
      return marcarSujo(
        {
          ...e,
          quadros: [...e.quadros.slice(0, etapa), nova, ...e.quadros.slice(etapa)],
          etapa,
          variacao: { ...e.variacao, ...structuredClone(nova) },
          selecao: null,
          historico: semHistoricoDaVariacao(e),
          alteracoes: e.alteracoes + 1,
        },
        true,
      );
    }

    case "excluirEtapa": {
      if (!e.variacao || e.etapa === 0) return e;
      const quadros = e.quadros.filter((_, i) => i !== e.etapa);
      const etapa = e.etapa - 1;
      return marcarSujo(
        {
          ...e,
          quadros,
          etapa,
          variacao: { ...e.variacao, ...structuredClone(quadros[etapa]) },
          selecao: null,
          historico: semHistoricoDaVariacao(e),
          alteracoes: e.alteracoes + 1,
        },
        true,
      );
    }
  }
}
