import type { Esquema } from "@/lib/esquemas";
import type { Estado } from "@/lib/quadro/estado";
import { ROTULO_TIPO } from "./rotulos";

export default function Cabecalho({ estado: e, esquema, aoSalvar }: { estado: Estado; esquema: Esquema; aoSalvar: () => void }) {
  return (
    <div className="board-cabecalho">
      <div className="board-titulo-grupo">
        <h2 className="board-titulo">{esquema.nome}</h2>
        <span className="board-formacao">{esquema.formacao}</span>
        <span className="board-tipo">{ROTULO_TIPO[esquema.tipo] || esquema.tipo}</span>
        <span className="board-sep"></span>
        <span className="board-variacao">{e.variacao!.nome}</span>
      </div>

      <div className="board-acoes">
        <span className={"dirty" + (e.sujo ? " dirty-visivel" : "")}>
          {e.alteracoes ? e.alteracoes + (e.alteracoes === 1 ? " alteração" : " alterações") : ""}
        </span>
        <button className="btn btn-primario" type="button" disabled={!e.sujo} onClick={aoSalvar}>
          {e.sujo ? "Salvar" : "Salvo"}
        </button>
      </div>
    </div>
  );
}
