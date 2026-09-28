// Valores fixos do domínio, sem dependência: o schema do banco, a validação e o front leem daqui.
export const TIPOS = ["ofensivo", "defensivo", "bola_parada"] as const;
export const CHAVES = ["padrao", "ofensivo", "defensivo", "custom"] as const;
export const TIMES = ["casa", "visitante"] as const;
export const TIMES_ZONA = ["casa", "visitante", "neutra"] as const;
export const TIPOS_DESENHO = ["mov", "passe", "livre"] as const;
/** Pontos de um traço livre; o editor espaça a captura para caber aqui. */
export const MAX_PONTOS_LIVRE = 240;
export const PLANOS = ["free", "premium"] as const;
/** Owner administra o sistema pelo painel /admin. Independe do plano. */
export const PAPEIS = ["usuario", "owner"] as const;
/** Etapas de uma jogada, contando o início (a própria variação). */
export const MAX_ETAPAS = 8;

/**
 * Arquétipos de Pro Clubs, agrupados pela classe de posição do jogo e nomeados como
 * aparecem em português. Só valem com o modo Pro Clubs ligado; fora dele o jogador
 * não tem arquétipo.
 */
export const ARQUETIPOS_POR_CLASSE = {
  Goleiro: ["Barreira", "Goleiro Líbero"],
  Defensor: ["Comandante", "Chefia", "Ambivalente"],
  "Meio-campo": ["Mata-ataques", "Compasso", "Maestro", "Cérebro", "Gatilho"],
  Atacante: ["O Bruxo", "A Capitã", "O Alvo"],
} as const;

export const ARQUETIPOS = Object.values(ARQUETIPOS_POR_CLASSE).flat();
export const MAX_ARQUETIPO = 24;
/** Nome de quem joga na posição, como o apelido no Pro Clubs. */
export const MAX_NOME_JOGADOR = 16;

/** Situações de bola parada que uma variação nova pode partir. */
export const SITUACOES = ["escanteio_e", "escanteio_d", "personalizada"] as const;
