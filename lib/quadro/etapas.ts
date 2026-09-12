// Etapas da jogada no editor. Guardada, a variação tem o início nos campos de sempre e as
// etapas seguintes em `etapas`, só com posições e marcações. Aqui cada etapa vira um quadro
// completo, com o elenco inteiro: o reducer e o campo editam um quadro sem saber de etapas.
import type { Esquema } from "../esquemas";

type VariacaoGuardada = Esquema["variacoes"][number];
type Etapa = VariacaoGuardada["etapas"][number];
export type Quadro = Pick<VariacaoGuardada, "bola" | "casa" | "visitante" | "desenhos" | "zonas" | "anotacoes">;

const TIMES = ["casa", "visitante"] as const;

const quadroDe = (q: Quadro): Quadro =>
  structuredClone({
    bola: q.bola,
    casa: q.casa,
    visitante: q.visitante,
    desenhos: q.desenhos,
    zonas: q.zonas,
    anotacoes: q.anotacoes,
  });

/** Início e etapas como quadros completos. Jogador sem posição numa etapa fica onde estava na anterior. */
export function quadrosDe(v: VariacaoGuardada): Quadro[] {
  const quadros = [quadroDe(v)];
  for (const etapa of v.etapas) {
    const anterior = quadros[quadros.length - 1];
    const posicoes = new Map(etapa.posicoes.map((p) => [`${p.time}:${p.numero}`, p]));
    const time = (t: (typeof TIMES)[number]) =>
      anterior[t].map((j) => {
        const p = j.em_campo ? posicoes.get(`${t}:${j.numero}`) : undefined;
        return p ? { ...j, x: p.x, y: p.y } : { ...j };
      });
    quadros.push(
      quadroDe({
        bola: etapa.bola,
        casa: time("casa"),
        visitante: time("visitante"),
        desenhos: etapa.desenhos,
        zonas: etapa.zonas,
        anotacoes: etapa.anotacoes,
      }),
    );
  }
  return quadros;
}

/** Etapas depois do início, no formato guardado. */
export const etapasDe = (quadros: Quadro[]): Etapa[] =>
  quadros.slice(1).map((q) => ({
    bola: q.bola,
    posicoes: TIMES.flatMap((time) =>
      q[time].filter((j) => j.em_campo).map((j) => ({ time, numero: j.numero, x: j.x!, y: j.y! })),
    ),
    desenhos: q.desenhos,
    zonas: q.zonas,
    anotacoes: q.anotacoes,
  }));

/**
 * Grava o quadro editado na etapa `indice`. O elenco é um só (quem existe, número, papel, quem
 * está em campo) e passa para todas as etapas; posições, bola e marcações das outras ficam.
 */
export function sincronizar(quadros: Quadro[], indice: number, editado: Quadro): Quadro[] {
  return quadros.map((q, i) => {
    if (i === indice) return quadroDe(editado);
    const time = (t: (typeof TIMES)[number]) =>
      editado[t].map((j, k) => {
        if (!j.em_campo) return { ...j, x: null, y: null };
        // Mesmo tamanho: o elenco mudou só em atributos, e a ordem casa (renumerar funciona).
        // Senão entrou ou saiu alguém, e o número é o que identifica.
        const antes = editado[t].length === q[t].length ? q[t][k] : q[t].find((o) => o.numero === j.numero);
        return antes?.em_campo && antes.x !== null ? { ...j, x: antes.x, y: antes.y } : { ...j };
      });
    return { ...q, casa: time("casa"), visitante: time("visitante") };
  });
}
