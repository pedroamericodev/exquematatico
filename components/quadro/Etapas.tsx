import { MAX_ETAPAS } from "@/lib/dominio";

/** Barra da jogada: etapas da variação (o início e as seguintes) e a reprodução. */
export default function Etapas({
  total,
  atual,
  tocando,
  aoIr,
  aoNova,
  aoExcluir,
  aoReproduzir,
}: {
  total: number;
  atual: number;
  tocando: number | null;
  aoIr: (indice: number) => void;
  aoNova: () => void;
  aoExcluir: () => void;
  aoReproduzir: () => void;
}) {
  const reproduzindo = tocando !== null;
  return (
    <div className="etapas">
      <span className="etapas-rotulo">Jogada</span>
      <div className="etapas-lista" role="tablist" aria-label="Etapas da jogada">
        {Array.from({ length: total }, (_, i) => (
          <button
            key={i}
            type="button"
            role="tab"
            aria-selected={i === atual}
            className={"etapa" + (reproduzindo ? (i === tocando ? " etapa-tocando" : "") : i === atual ? " etapa-atual" : "")}
            disabled={reproduzindo}
            onClick={() => aoIr(i)}
          >
            {i === 0 ? "Início" : i}
          </button>
        ))}
        {total < MAX_ETAPAS && (
          <button
            type="button"
            className="etapa etapa-nova"
            title="Nova etapa depois desta: copia as posições, sem setas, zonas e notas"
            aria-label="Nova etapa"
            disabled={reproduzindo}
            onClick={aoNova}
          >
            +
          </button>
        )}
      </div>
      <div className="etapas-acoes">
        {atual > 0 && !reproduzindo && (
          <button type="button" className="btn btn-mini" onClick={aoExcluir}>
            Excluir etapa
          </button>
        )}
        <button
          type="button"
          className="btn btn-mini btn-primario"
          disabled={total < 2}
          title={total < 2 ? "Adicione uma etapa para reproduzir a jogada" : undefined}
          onClick={aoReproduzir}
        >
          {reproduzindo ? "Parar" : "Reproduzir"}
        </button>
      </div>
    </div>
  );
}
