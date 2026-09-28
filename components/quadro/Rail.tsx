import type { Ferramenta } from "@/lib/quadro/estado";

export const FERRAMENTAS: { id: Ferramenta; nome: string; tecla: string; grupo: number }[] = [
  { id: "select", nome: "Selecionar", tecla: "V", grupo: 0 },
  { id: "bola", nome: "Posicionar a bola", tecla: "B", grupo: 1 },
  { id: "mov", nome: "Movimentação", tecla: "M", grupo: 2 },
  { id: "passe", nome: "Linha de passe", tecla: "P", grupo: 2 },
  { id: "livre", nome: "Desenho livre", tecla: "D", grupo: 2 },
  { id: "zona", nome: "Zona tática", tecla: "Z", grupo: 3 },
  { id: "texto", nome: "Nota tática", tecla: "T", grupo: 3 },
];

const ICONES: Record<Ferramenta, React.ReactNode> = {
  select: <path d="M5 3l14 8-6.2 1.6L10.5 19z" />,
  bola: (
    <>
      <circle cx="12" cy="12" r="8.4" />
      <polygon points="12,7.6 16.2,10.6 14.6,15.6 9.4,15.6 7.8,10.6" fill="currentColor" stroke="none" />
      <path d="M12 7.6V3.6M16.2 10.6l3.8-1.2M14.6 15.6l2.4 3.2M9.4 15.6L7 18.8M7.8 10.6L4 9.4" />
    </>
  ),
  mov: (
    <>
      <path d="M3 12h11" strokeWidth="2" />
      <polygon points="20,12 13.6,8.3 13.6,15.7" fill="currentColor" stroke="none" />
    </>
  ),
  passe: (
    <>
      <path d="M2.6 12h2.8M8 12h2.8M13.4 12h1.2" strokeWidth="2.2" />
      <polygon points="20,12 14.4,8.6 14.4,15.4" fill="currentColor" stroke="none" />
    </>
  ),
  livre: <path d="M3.5 17c2.2-4.4 4.2-6.2 6-5.4 2.1.9.6 5.2 2.9 5.9 2.4.7 4.1-4.6 8.1-9" />,
  zona: <rect x="3.5" y="5.5" width="17" height="13" strokeDasharray="3.6 3" />,
  texto: <path d="M5 6.5V5h14v1.5M12 5v14M9 19h6" />,
};

/** Ações do time adversário, sempre a um clique: preencher e limpar o campo. */
const ADVERSARIO = {
  time: "M4 20v-1a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v1M12 4a3.6 3.6 0 1 1 0 7.2A3.6 3.6 0 0 1 12 4",
  limpar: "M5 5l14 14M19 5L5 19",
};

export default function Rail({
  ativa,
  adversarioEmCampo,
  aoTrocar,
  aoAdversario,
}: {
  ativa: Ferramenta;
  adversarioEmCampo: number;
  aoTrocar: (id: Ferramenta) => void;
  aoAdversario: (acao: "todos" | "nenhum") => void;
}) {
  return (
    <div className="rail">
      {FERRAMENTAS.map((f, i) => {
        const anterior = FERRAMENTAS[i - 1];
        return (
          <button
            key={f.id}
            type="button"
            className={
              "ferramenta" +
              (ativa === f.id ? " ferramenta-ativa" : "") +
              (anterior && anterior.grupo !== f.grupo ? " rail-grupo" : "")
            }
            aria-label={f.nome}
            onClick={() => aoTrocar(f.id)}
          >
            <svg
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              {ICONES[f.id]}
            </svg>
            <span className="dica">
              <span>{f.nome}</span>
              <kbd>{f.tecla}</kbd>
            </span>
          </button>
        );
      })}

      <div className="rail-adversario">
        <button
          type="button"
          className="ferramenta"
          aria-label="Adversário completo em campo"
          disabled={adversarioEmCampo >= 11}
          onClick={() => aoAdversario("todos")}
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            <path d={ADVERSARIO.time} />
          </svg>
          <span className="dica">
            <span>Adversário completo</span>
          </span>
        </button>
        <button
          type="button"
          className="ferramenta"
          aria-label="Tirar o adversário do campo"
          disabled={adversarioEmCampo === 0}
          onClick={() => aoAdversario("nenhum")}
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            <path d={ADVERSARIO.limpar} />
          </svg>
          <span className="dica">
            <span>Tirar o adversário</span>
          </span>
        </button>
      </div>
    </div>
  );
}
