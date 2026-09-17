// Situações de bola parada: posicionam o time da casa no campo de ataque a partir da
// formação, em vez de começar da variação Padrão.
//
// O campo é horizontal, 0-100 em cada eixo, e a casa ataca para a direita. O escanteio
// esquerdo é cobrado no canto de cima (y baixo) e o direito no de baixo (y alto), como
// se vê da linha de fundo do adversário.
import { JOGO } from "./campo";
import { PAPEL_GOLEIRO, gerarTime, type Posicao } from "./formacao";

export type Situacao = "escanteio_e" | "escanteio_d" | "personalizada";

export const ROTULO_SITUACAO: Record<Situacao, string> = {
  escanteio_e: "Escanteio esquerdo",
  escanteio_d: "Escanteio direito",
  personalizada: "Personalizada",
};

/** Bandeirinha do escanteio, junto da linha de fundo do adversário. */
const CANTO = { x: 96.5, alto: 4.5, baixo: 95.5 };
/** Quem cobra fica ao lado da bandeirinha, um passo para dentro do campo. */
const COBRADOR = { x: 93.0, recuo: 4.0 };
const GOLEIRO_X = 6.0;

/**
 * Área do adversário onde o time se agrupa. x cresce em direção à linha de fundo; a
 * segunda trave e a entrada da área ficam nas pontas desta faixa.
 */
const ALVOS: { x: number; y: number }[] = [
  { x: 88.0, y: 38.0 },
  { x: 88.0, y: 50.0 },
  { x: 88.0, y: 62.0 },
  { x: 82.0, y: 44.0 },
  { x: 82.0, y: 56.0 },
  { x: 76.0, y: 50.0 },
];
/** Quem não sobe fica de vigia contra o contra-ataque. */
const VIGIAS: { x: number; y: number }[] = [
  { x: 62.0, y: 30.0 },
  { x: 62.0, y: 70.0 },
  { x: 45.0, y: 50.0 },
  { x: 34.0, y: 38.0 },
  { x: 34.0, y: 62.0 },
];

const arredondar = (v: number) => Number(v.toFixed(1));
const dentro = (v: number, minimo: number, maximo: number) => arredondar(Math.min(maximo, Math.max(minimo, v)));

/** Posição da bola na bandeirinha do lado cobrado. */
export function bolaDaSituacao(situacao: Situacao): { x: number; y: number } | null {
  if (situacao === "personalizada") return null;
  return { x: CANTO.x, y: situacao === "escanteio_e" ? CANTO.alto : CANTO.baixo };
}

/**
 * O time da casa posicionado para cobrar o escanteio.
 *
 * O goleiro fica na própria meta. Quem cobra encosta na bandeirinha; os mais ofensivos
 * ocupam a área e o restante cobre o contra-ataque, na ordem em que a formação os lista
 * (a formação vem do mais defensivo para o mais ofensivo, então a lista é percorrida de trás
 * para frente).
 */
export function timeDaSituacao(formacao: string, situacao: Situacao): Posicao[] {
  const base = gerarTime(formacao);
  if (situacao === "personalizada") return base;

  const alto = situacao === "escanteio_e";
  const goleiro = base.find((j) => j.papel === PAPEL_GOLEIRO);
  // Do mais ofensivo para o mais defensivo: quem ataca ocupa a área, o resto vigia.
  const linha = base.filter((j) => j.papel !== PAPEL_GOLEIRO).reverse();
  const [cobrador, ...demais] = linha;

  const posicionados: Posicao[] = [];
  if (goleiro) posicionados.push({ ...goleiro, x: GOLEIRO_X, y: 50.0 });
  if (cobrador) {
    posicionados.push({
      ...cobrador,
      x: COBRADOR.x,
      y: alto ? CANTO.alto + COBRADOR.recuo : CANTO.baixo - COBRADOR.recuo,
    });
  }

  demais.forEach((jogador, i) => {
    const alvo = i < ALVOS.length ? ALVOS[i] : VIGIAS[Math.min(i - ALVOS.length, VIGIAS.length - 1)];
    // Espelha em y para o escanteio de baixo: a área é ocupada do lado de onde a bola vem.
    const y = alto ? alvo.y : 100.0 - alvo.y;
    posicionados.push({
      ...jogador,
      x: dentro(alvo.x, JOGO.x0, JOGO.x1),
      y: dentro(y, JOGO.y0, JOGO.y1),
    });
  });

  return posicionados.sort((a, b) => a.numero - b.numero);
}
