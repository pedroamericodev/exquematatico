// Geometria do campo e da camada tática.
// O viewBox é fixo em unidades do campo real, então o traço não escala com a tela.
export const VB_LARGURA = 1110;
export const VB_ALTURA = 720;

export const JOGO = { x0: 2.7, x1: 97.3, y0: 2.8, y1: 97.2 };

export type Ponto = { x: number; y: number };

export const limitar = (valor: number, minimo: number, maximo: number) =>
  Math.min(maximo, Math.max(minimo, valor));

export const paraUnidades = (x: number, y: number) => ({
  px: (x / 100) * VB_LARGURA,
  py: (y / 100) * VB_ALTURA,
});

export const dentroDoGramado = (x: number, y: number): Ponto => ({
  x: limitar(x, JOGO.x0, JOGO.x1),
  y: limitar(y, JOGO.y0, JOGO.y1),
});

export function percentualDoPonteiro(elemento: Element, evento: { clientX: number; clientY: number }): Ponto {
  const caixa = elemento.getBoundingClientRect();
  return {
    x: limitar(((evento.clientX - caixa.left) / caixa.width) * 100, 0, 100),
    y: limitar(((evento.clientY - caixa.top) / caixa.height) * 100, 0, 100),
  };
}

/** Diâmetro da ficha em px para a largura do campo na tela. */
export const tamanhoFicha = (largura: number) =>
  Math.round(Math.min(38, Math.max(26, (largura || 800) * 0.036)));

/** Medidas do campo na tela que a ancoragem das setas precisa: raio em % da largura e altura/largura. */
export function geometriaDo(campo: HTMLElement) {
  const caixa = campo.getBoundingClientRect();
  return {
    raio: ((tamanhoFicha(caixa.width) * 0.8) / caixa.width) * 100,
    proporcao: caixa.height / caixa.width,
  };
}

/** Coordenada gravada: duas casas, como o MVP. */
export const fixar = (v: number) => Number(v.toFixed(2));

export type Seta = { x1: number; y1: number; x2: number; y2: number };

export function geometriaDaSeta(marcacao: Seta) {
  const p1 = paraUnidades(marcacao.x1, marcacao.y1);
  const p2 = paraUnidades(marcacao.x2, marcacao.y2);
  const angulo = Math.atan2(p2.py - p1.py, p2.px - p1.px);
  const COMPRIMENTO_PONTA = 17;
  const LARGURA_PONTA = 7;
  const RECUO = 13;

  const fimX = p2.px - Math.cos(angulo) * RECUO;
  const fimY = p2.py - Math.sin(angulo) * RECUO;
  const baseX = p2.px - Math.cos(angulo) * COMPRIMENTO_PONTA;
  const baseY = p2.py - Math.sin(angulo) * COMPRIMENTO_PONTA;
  const normalX = -Math.sin(angulo) * LARGURA_PONTA;
  const normalY = Math.cos(angulo) * LARGURA_PONTA;

  return {
    corpo: `M${p1.px.toFixed(1)} ${p1.py.toFixed(1)} L${fimX.toFixed(1)} ${fimY.toFixed(1)}`,
    ponta: [
      `${p2.px.toFixed(1)},${p2.py.toFixed(1)}`,
      `${(baseX + normalX).toFixed(1)},${(baseY + normalY).toFixed(1)}`,
      `${(baseX - normalX).toFixed(1)},${(baseY - normalY).toFixed(1)}`,
    ].join(" "),
    origem: p1,
  };
}

/** Caminho SVG de um traço livre (x e y alternados, em % do campo). */
export function caminhoLivre(pontos: number[]) {
  let d = "";
  for (let i = 0; i < pontos.length; i += 2) {
    const { px, py } = paraUnidades(pontos[i], pontos[i + 1]);
    d += `${i ? "L" : "M"}${px.toFixed(1)} ${py.toFixed(1)}`;
  }
  return d;
}

export function corDoTime(time: string) {
  if (time === "casa") return "var(--casa)";
  if (time === "visitante") return "var(--adversario)";
  return "var(--chalk)";
}
