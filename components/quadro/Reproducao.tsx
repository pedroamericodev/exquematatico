import { nomeDaEtapa } from "./Etapas";

export const VELOCIDADES = [0.5, 1, 2] as const;
export type Velocidade = (typeof VELOCIDADES)[number];

/**
 * Barra da jogada, ancorada na base do campo. Com uma etapa só não há o que reproduzir, então
 * ela mostra o caminho de criar a segunda: escondê-la esconderia também como animar.
 */
export default function Reproducao({
  total,
  posicao,
  tocando,
  velocidade,
  aoAlternar,
  aoIr,
  aoReiniciar,
  aoVelocidade,
  aoNovaEtapa,
}: {
  total: number;
  /** Etapa mostrada na linha do tempo: a que toca ou a que está em edição. */
  posicao: number;
  tocando: boolean;
  velocidade: Velocidade;
  aoAlternar: () => void;
  aoIr: (indice: number) => void;
  aoReiniciar: () => void;
  aoVelocidade: (v: Velocidade) => void;
  aoNovaEtapa: () => void;
}) {
  const proxima = VELOCIDADES[(VELOCIDADES.indexOf(velocidade) + 1) % VELOCIDADES.length];

  if (total < 2) {
    return (
      <div className="reproducao reproducao-vazia">
        <button type="button" className="btn btn-fantasma btn-mini" onClick={aoNovaEtapa}>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
          Animar jogada
        </button>
        <span className="reproducao-dica">Crie uma etapa e mova os jogadores para a posição seguinte.</span>
      </div>
    );
  }

  return (
    <div className="reproducao" role="group" aria-label="Reprodução da jogada">
      <button
        type="button"
        className="reproducao-btn reproducao-play"
        aria-label={tocando ? "Pausar" : "Reproduzir"}
        title={tocando ? "Pausar" : "Reproduzir"}
        onClick={aoAlternar}
      >
        {tocando ? (
          <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M6 4h4.5v16H6zM13.5 4H18v16h-4.5z" />
          </svg>
        ) : (
          <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M6 3.5l14 8.5-14 8.5z" />
          </svg>
        )}
      </button>

      <div className="reproducao-linha">
        <input
          type="range"
          min={0}
          max={total - 1}
          step={1}
          value={posicao}
          aria-label="Etapa"
          aria-valuetext={nomeDaEtapa(posicao)}
          onChange={(ev) => aoIr(Number(ev.target.value))}
        />
        <div className="reproducao-marcas" aria-hidden="true">
          {Array.from({ length: total }, (_, i) => (
            <span key={i} className={"reproducao-marca" + (i <= posicao ? " reproducao-marca-feita" : "")} />
          ))}
        </div>
      </div>

      <span className="reproducao-etapa">{nomeDaEtapa(posicao)}</span>

      <button
        type="button"
        className="reproducao-btn reproducao-velocidade"
        title={`Velocidade ${velocidade}× — clique para ${proxima}×`}
        aria-label={`Velocidade ${velocidade}×`}
        onClick={() => aoVelocidade(proxima)}
      >
        {velocidade}×
      </button>
      <button type="button" className="reproducao-btn" title="Reiniciar" aria-label="Reiniciar" onClick={aoReiniciar}>
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 11a8 8 0 1 1 2.3 5.7M4 5v6h6" />
        </svg>
      </button>
    </div>
  );
}
