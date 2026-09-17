import type { Esquema } from "@/lib/esquemas";
import type { Estado } from "@/lib/quadro/estado";
import Etapas from "./Etapas";
import { ROTULO_TIPO } from "./rotulos";

type Aba = Estado["aba"];

/** Faixa acima do campo: identidade do plano, estado de gravação, etapa da jogada e acesso ao drawer. */
export default function Cabecalho({
  estado: e,
  esquema,
  reproduzindo,
  aoSalvar,
  aoIrEtapa,
  aoNovaEtapa,
  aoExcluirEtapa,
  aoAba,
}: {
  estado: Estado;
  esquema: Esquema;
  reproduzindo: boolean;
  aoSalvar: () => void;
  aoIrEtapa: (indice: number) => void;
  aoNovaEtapa: () => void;
  aoExcluirEtapa: () => void;
  aoAba: (aba: Aba) => void;
}) {
  const drawerEm = (aba: Aba) => e.inspectorAberto && (e.selecao || e.inspectorFixado) && e.aba === aba;
  return (
    <div className="board-cabecalho">
      <div className="board-titulo-grupo">
        <h2 className="board-titulo">{esquema.nome}</h2>
        <div className="board-meta">
          <span className="board-formacao">{esquema.formacao}</span>
          <span className="board-meta-sep">·</span>
          <span>{ROTULO_TIPO[esquema.tipo] || esquema.tipo}</span>
          <span className="board-meta-sep">·</span>
          <span className="board-variacao">{e.variacao!.nome}</span>
        </div>
      </div>

      <div className={"gravacao" + (e.sujo ? " gravacao-suja" : "")} role="status">
        {e.sujo ? "Alterações não salvas" : "Salvo"}
      </div>
      {e.sujo && (
        <button className="btn btn-primario btn-mini" type="button" onClick={aoSalvar}>
          Salvar
        </button>
      )}

      <div className="board-sep"></div>

      <Etapas
        total={e.quadros.length}
        atual={e.etapa}
        reproduzindo={reproduzindo}
        aoIr={aoIrEtapa}
        aoNova={aoNovaEtapa}
        aoExcluir={aoExcluirEtapa}
      />

      <div className="board-acoes">
        <button
          type="button"
          className={"btn btn-fantasma btn-mini" + (drawerEm("contexto") ? " btn-ligado" : "")}
          aria-pressed={!!drawerEm("contexto")}
          onClick={() => aoAba("contexto")}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <path d="M4 5h16v14H4zM15 5v14M7 9h5M7 12h5" />
          </svg>
          Contexto
        </button>
        <button
          type="button"
          className={"btn btn-fantasma btn-mini" + (drawerEm("banco") ? " btn-ligado" : "")}
          aria-pressed={!!drawerEm("banco")}
          onClick={() => aoAba("banco")}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <path d="M4 7h16M4 12h16M4 17h10" />
          </svg>
          Banco
        </button>
      </div>
    </div>
  );
}
