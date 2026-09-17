import { ARQUETIPOS_POR_CLASSE } from "@/lib/dominio";

/**
 * Um glifo por arquétipo, desenhado no mesmo traço fino das ferramentas do rail.
 * O viewBox é 24x24 e o traço usa currentColor, então o ícone herda a cor da ficha.
 */
const ICONES: Record<string, React.ReactNode> = {
  // Goleiro: muralha fechada e goleiro que sai jogando.
  Barreira: <path d="M4 7h16v10H4zM9 7v10M15 7v10" />,
  "Goleiro Líbero": <path d="M5 17V9a7 7 0 0 1 14 0v8M5 13h14" />,
  // Defensor: quem manda na linha, quem cobre e quem faz os dois.
  Comandante: <path d="M12 3l7 3v6c0 4-3 6.5-7 8-4-1.5-7-4-7-8V6z" />,
  Chefia: <path d="M4 18V8l4 3 4-6 4 6 4-3v10z" />,
  Ambivalente: <path d="M4 9h11l-3-3M20 15H9l3 3" />,
  // Meio-campo: marcar, dar o ritmo, reger, ler o jogo e acionar.
  "Mata-ataques": <path d="M12 3v18M5 8l14 8M19 8L5 16" />,
  Compasso: <path d="M12 3.5v3M12 6.5L6.5 20.5M12 6.5L17.5 20.5M8.6 15h6.8" />,
  Maestro: <path d="M6 18a2.5 2.5 0 1 0 3-2.4V5l9 2.5v9M18 19a2.5 2.5 0 1 0 0-5" />,
  "Cérebro": <path d="M9.5 4.5a3 3 0 0 0-3 3 2.8 2.8 0 0 0-1 5.2V16a3.5 3.5 0 0 0 7 0V4.8a3 3 0 0 0-3-.3zM14.5 4.5a3 3 0 0 1 3 3 2.8 2.8 0 0 1 1 5.2V16a3.5 3.5 0 0 1-7 0" />,
  Gatilho: <path d="M13 2L5 13h6l-1 9 9-12h-6z" />,
  // Atacante: quem inventa, quem lidera e quem é a referência na área.
  "O Bruxo": <path d="M12 3l2.2 5.4L20 9.6l-4 4 1 5.9-5-2.8-5 2.8 1-5.9-4-4 5.8-1.2z" />,
  "A Capitã": <path d="M6 21V4h9l-1.5 3.5L15 11H6M6 4h12" />,
  "O Alvo": (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="3.6" />
    </>
  ),
};

export const iconeDoArquetipo = (arquetipo: string | null | undefined) =>
  (arquetipo && ICONES[arquetipo]) || null;

/** Classe de posição a que o arquétipo pertence, para o painel e a legenda. */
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
