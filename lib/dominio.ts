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
