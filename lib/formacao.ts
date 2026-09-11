// Gera as posições de um time a partir da string de formação (ex.: '4-3-3').
//
// O campo é horizontal, 0-100 em cada eixo, e o time da casa ataca para a direita: o goleiro
// fica em x baixo (perto da própria meta, à esquerda) e os atacantes em x alto. O adversário
// é o espelho horizontal disso.
//
// A formação lista os jogadores de linha do setor mais defensivo ao mais ofensivo, sem o
// goleiro: '4-3-3' são 4 defensores, 3 meias e 3 atacantes, totalizando 10 + goleiro.
//
// As formações listadas em FORMACOES usam posicionamento real; o resto cai na regra
// geométrica deste módulo.
import { FORMACOES, type Posicao } from "./formacoes-reais";

export type { Posicao };

const GOLEIRO_X = 6.0;
// O ataque para antes do meio-campo: sem essa folga os atacantes centrais dos dois times,
// ambos em y = 50, ficam um por cima do outro.
const LINHA_X_DEFESA = 14.0;
const LINHA_X_ATAQUE = 44.0;

export const PAPEL_GOLEIRO = "GOL";
const PAPEIS_POR_SETOR: Record<number, string[]> = {
  2: ["ZAG", "ATA"],
  3: ["ZAG", "MEI", "ATA"],
  4: ["ZAG", "VOL", "MEI", "ATA"],
  5: ["ZAG", "VOL", "MEI", "PONTA", "ATA"],
};
// O mínimo difere por setor: defesa de 3 é de zagueiros puros, enquanto ataque de 3 já é
// ponta-centroavante-ponta.
const PAPEIS_EXTREMO: Record<string, { papeis: [string, string]; minimo: number }> = {
  ZAG: { papeis: ["LE", "LD"], minimo: 4 },
  ATA: { papeis: ["PONTA", "PONTA"], minimo: 3 },
};

export class FormacaoInvalida extends Error {}

// Equivale ao round(v, 1) do Python para os valores gerados aqui, que nunca caem em empate.
const arredondar = (v: number) => Number(v.toFixed(1));

/** '4-3-3' -> [4, 3, 3]. Erro se não somar 10 jogadores de linha. */
export function analisar(formacao: string): number[] {
  if (typeof formacao !== "string" || !formacao.trim()) {
    throw new FormacaoInvalida("Formação obrigatória.");
  }
  const partes = formacao
    .replaceAll("–", "-")
    .split("-")
    .map((p) => p.trim())
    .filter(Boolean);
  if (partes.length < 2) {
    throw new FormacaoInvalida("Formação deve ter ao menos dois setores, ex.: 4-4-2.");
  }
  if (!partes.every((p) => /^\+?\d+$/.test(p))) {
    throw new FormacaoInvalida(
      "Formação deve conter apenas números separados por '-', ex.: 4-3-3.",
    );
  }
  const setores = partes.map(Number);
  if (setores.some((s) => s < 1)) {
    throw new FormacaoInvalida("Cada setor da formação deve ter ao menos um jogador.");
  }
  const soma = setores.reduce((a, b) => a + b, 0);
  if (soma !== 10) {
    throw new FormacaoInvalida(
      `A formação ${formacao} soma ${soma} jogadores de linha; o esperado é 10 (o goleiro não entra).`,
    );
  }
  if (setores.length > 5) {
    throw new FormacaoInvalida(
      "Formação com setores demais; use no máximo cinco, ex.: 4-2-3-1.",
    );
  }
  return setores;
}

function xsSetores(qtdSetores: number): number[] {
  if (qtdSetores === 1) return [(LINHA_X_DEFESA + LINHA_X_ATAQUE) / 2];
  const passo = (LINHA_X_ATAQUE - LINHA_X_DEFESA) / (qtdSetores - 1);
  return Array.from({ length: qtdSetores }, (_, i) => LINHA_X_DEFESA + passo * i);
}

/** Distribui qtd jogadores igualmente na altura, com margem nas pontas. */
function ys(qtd: number): number[] {
  if (qtd === 1) return [50.0];
  const margem = qtd <= 3 ? 15.0 : 12.0;
  const passo = (100 - 2 * margem) / (qtd - 1);
  return Array.from({ length: qtd }, (_, i) => margem + passo * i);
}

/** Distribui os jogadores por setor, para a formação que não está em FORMACOES. */
function gerarPorGeometria(setores: number[]): Posicao[] {
  const jogadores: Posicao[] = [{ numero: 1, papel: PAPEL_GOLEIRO, x: GOLEIRO_X, y: 50.0 }];
  const papeis = PAPEIS_POR_SETOR[setores.length];
  const xs = xsSetores(setores.length);
  let numero = 2;
  setores.forEach((qtd, indiceSetor) => {
    const base = papeis[indiceSetor];
    const extremo = PAPEIS_EXTREMO[base];
    ys(qtd).forEach((y, indiceY) => {
      let papel = base;
      if (extremo && qtd >= extremo.minimo && (indiceY === 0 || indiceY === qtd - 1)) {
        papel = extremo.papeis[indiceY === 0 ? 0 : 1];
      }
      jogadores.push({ numero, papel, x: xs[indiceSetor], y });
      numero += 1;
    });
  });
  return jogadores;
}

/**
 * Devolve 11 jogadores (goleiro + linha) posicionados conforme a formação.
 * Com adversario o time é espelhado no eixo horizontal: ataca para a esquerda.
 */
export function gerarTime(formacao: string, adversario = false): Posicao[] {
  const setores = analisar(formacao);
  const reais = FORMACOES[formacao];
  const jogadores = reais ? reais.map((j) => ({ ...j })) : gerarPorGeometria(setores);

  return jogadores.map((j) => {
    const x = adversario ? 100.0 - j.x : j.x;
    const y = adversario ? 100.0 - j.y : j.y;
    return { ...j, x: arredondar(x), y: arredondar(y) };
  });
}

// Positivo avança o time da casa, em direção ao gol adversário.
const DESLOCAMENTO: Record<string, number> = { padrao: 0.0, ofensivo: 11.0, defensivo: -5.5 };

// Espaço mínimo entre o goleiro e o jogador de linha mais recuado. A ficha ocupa cerca de
// 3 pontos do eixo x, então abaixo disso as duas se sobrepõem na tela.
const FOLGA_GOLEIRO = 4.0;

// Distância mínima da linha central que o time mais avançado respeita. Sem ela os dois
// times cruzam o meio-campo e os atacantes centrais, ambos em y = 50, se sobrepõem.
const FOLGA_MEIO = 3.0;

/**
 * Move o time inteiro no eixo x, menos o goleiro, que fica na meta.
 *
 * No OFENSIVO a casa avança e o adversário recua para proteger o gol; no DEFENSIVO a casa
 * recua e o adversário avança. Os dois se movem para o mesmo lado do campo, o que mantém
 * a distância entre as linhas e evita que as fichas se sobreponham.
 *
 * Recuar o time sem mover o goleiro faria a defesa passar por cima dele, então o recuo
 * para em FOLGA_GOLEIRO da meta.
 */
export function aplicarDeslocamento(
  jogadores: Posicao[],
  chave: string,
  adversario = false,
): Posicao[] {
  let delta = DESLOCAMENTO[chave] ?? 0.0;
  const goleiro = jogadores.find((j) => j.papel === PAPEL_GOLEIRO);
  const linha = jogadores.filter((j) => j.papel !== PAPEL_GOLEIRO);

  if (goleiro && linha.length) {
    // O time se move como bloco: em vez de limitar cada jogador, o deslocamento inteiro
    // é reduzido até o mais recuado caber. Limitar um a um comprimiria as linhas e
    // empilharia volante sobre zagueiro.
    const xs = linha.map((j) => j.x);
    if (adversario) {
      // O adversário defende à direita: recuar é crescer em x, avançar é diminuir.
      const recuo = Math.max(...xs) + delta - (goleiro.x - FOLGA_GOLEIRO);
      if (recuo > 0) delta -= recuo;
      const avanco = Math.min(...xs) + delta - (50.0 + FOLGA_MEIO);
      if (avanco < 0) delta -= avanco;
    } else {
      const recuo = Math.min(...xs) + delta - (goleiro.x + FOLGA_GOLEIRO);
      if (recuo < 0) delta -= recuo;
      const avanco = Math.max(...xs) + delta - (50.0 - FOLGA_MEIO);
      if (avanco > 0) delta -= avanco;
    }
  }

  return jogadores.map((j) =>
    j.papel === PAPEL_GOLEIRO
      ? { ...j }
      : { ...j, x: arredondar(Math.min(100.0, Math.max(0.0, j.x + delta))) },
  );
}
