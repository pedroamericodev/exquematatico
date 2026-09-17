import { ARQUETIPOS_POR_CLASSE } from "@/lib/dominio";

/**
 * Um glifo por arquétipo, desenhado no mesmo traço fino do rail e seguindo o símbolo que
 * o próprio jogo usa para cada um. O viewBox é 24x24 e o traço herda currentColor, então o
 * ícone pega a cor do time dentro da ficha.
 */
const ICONES: Record<string, React.ReactNode> = {
  // Goleiro: cadeado (gol trancado) e vassoura (goleiro que limpa a área).
  Barreira: (
    <>
      <rect x="4.5" y="10.5" width="15" height="9.5" rx="1.2" />
      <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
    </>
  ),
  "Goleiro Líbero": <path d="M14.5 3.5l6 6M16.5 5.5L7 15l-3.5 5.5L9 17l9.5-9.5M5.5 16.5l2 2" />,
  // Defensor: sifão que contorna, punho que impõe e escudo que cobre.
  Comandante: <path d="M5 6.5h7a3.5 3.5 0 0 1 0 7h-2a3.5 3.5 0 0 0 0 7h7" />,
  Chefia: (
    <>
      <path d="M7 11V6.5a1.75 1.75 0 0 1 3.5 0V11m0-1.5V5a1.75 1.75 0 0 1 3.5 0v4.5m0 .5V6.5a1.75 1.75 0 0 1 3.5 0V14a6 6 0 0 1-12 0v-2.5a1.75 1.75 0 0 1 3.5 0" />
    </>
  ),
  Ambivalente: <path d="M12 3.5l7.5 3v6.2c0 4.3-3 7-7.5 8.3-4.5-1.3-7.5-4-7.5-8.3V6.5z" />,
  // Meio-campo: raio duplo, reciclagem, batuta com diamante, lâmpada e raio simples.
  "Mata-ataques": <path d="M13.5 2.5L6 12.5h4.2L9.5 21.5 18 11h-4.3z" />,
  Compasso: <path d="M8 6.5h8l-2.5-3M18 9.5l-3.5 6.5M16 17.5H8l2.5 3M6 14.5L9.5 8" />,
  Maestro: (
    <>
      <path d="M12 3l2 3.5L12 10 10 6.5z" />
      <path d="M12 10v11" />
    </>
  ),
  "Cérebro": (
    <>
      <path d="M8.5 14.5a4.5 4.5 0 1 1 7 0c-.8 1-1.2 1.7-1.3 2.5h-4.4c-.1-.8-.5-1.5-1.3-2.5z" />
      <path d="M10 20h4" />
    </>
  ),
  Gatilho: <path d="M13 2.5L6.5 13h4.3l-.8 8.5L18 11h-4.4z" />,
  // Atacante: cartola do mágico, bandeiras de chegada e alvo.
  "O Bruxo": (
    <>
      <path d="M8.5 13.5l1-8.5a1 1 0 0 1 1.3-.9l3 .9a1 1 0 0 1 .7 1.1l-1 7.4" />
      <path d="M3.5 14.5c2 1.5 5 2.3 8.5 2.3s6.5-.8 8.5-2.3" />
    </>
  ),
  "A Capitã": (
    <>
      <path d="M6 21V3M6 4.5h6l-1 2.5 1 2.5H6M13 10h6l-1 2.5 1 2.5h-6" />
    </>
  ),
  "O Alvo": (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="3.5" />
    </>
  ),
};

export const iconeDoArquetipo = (arquetipo: string | null | undefined) =>
  (arquetipo && ICONES[arquetipo]) || null;

/** Classe de posição a que o arquétipo pertence, para agrupar a grade de escolha. */
export function classeDoArquetipo(arquetipo: string): string | null {
  for (const [classe, nomes] of Object.entries(ARQUETIPOS_POR_CLASSE)) {
    if ((nomes as readonly string[]).includes(arquetipo)) return classe;
  }
  return null;
}

/** Glifo do arquétipo; devolve null quando o arquétipo não tem desenho. */
export default function IconeArquetipo({
  arquetipo,
  tamanho = 16,
}: {
  arquetipo: string | null | undefined;
  tamanho?: number;
}) {
  const desenho = iconeDoArquetipo(arquetipo);
  if (!desenho) return null;
  return (
    <svg
      width={tamanho}
      height={tamanho}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {desenho}
    </svg>
  );
}
