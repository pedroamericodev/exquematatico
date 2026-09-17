// Valores fixos do domínio, sem dependência: o schema do banco, a validação e o front leem daqui.
export const TIPOS = ["ofensivo", "defensivo", "bola_parada"] as const;
export const CHAVES = ["padrao", "ofensivo", "defensivo", "custom"] as const;
export const TIMES = ["casa", "visitante"] as const;
export const TIMES_ZONA = ["casa", "visitante", "neutra"] as const;
export const TIPOS_DESENHO = ["mov", "passe"] as const;
export const PLANOS = ["free", "premium"] as const;
/** Owner administra o sistema pelo painel /admin. Independe do plano. */
export const PAPEIS = ["usuario", "owner"] as const;
/** Etapas de uma jogada, contando o início (a própria variação). */
export const MAX_ETAPAS = 8;

/**
 * Arquétipos de Pro Clubs do EA FC 27, agrupados pela classe de posição do jogo.
 * Só valem com o modo Pro Clubs ligado no plano; fora dele o jogador não tem arquétipo.
 */
export const ARQUETIPOS_POR_CLASSE = {
  Goleiro: ["Shot Stopper", "Sweeper Keeper"],
  Defensor: ["Boss", "Progressor", "Marauder", "Disruptor"],
  "Meio-campo": ["Maestro", "Creator", "Recycler", "Spark"],
  Atacante: ["Finisher", "Target", "Magician"],
} as const;

export const ARQUETIPOS = Object.values(ARQUETIPOS_POR_CLASSE).flat();
export const MAX_ARQUETIPO = 24;

/** Situações de bola parada que uma variação nova pode partir. */
export const SITUACOES = ["escanteio_e", "escanteio_d", "personalizada"] as const;
