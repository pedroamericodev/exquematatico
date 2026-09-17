import type { Esquema } from "@/lib/esquemas";
import type { Estado } from "@/lib/quadro/estado";
import Etapas from "./Etapas";
import Menu, { type ItemMenu } from "./Menu";
import { GLIFO_TIPO, ROTULO_TIPO } from "./rotulos";

type Aba = Estado["aba"];

/** O que vai escrito sob cada ficha; entra no menu do plano como três opções exclusivas. */
const ROTULOS: { valor: Estado["rotulos"]; nome: string }[] = [
  { valor: "arquetipo", nome: "Rótulo: arquétipo" },
  { valor: "papel", nome: "Rótulo: posição" },
  { valor: "nenhum", nome: "Rótulo: nenhum" },
];
export type AcaoPlano = "recarregar" | "editar" | "duplicar" | "excluir";

/**
 * Faixa acima do campo. Concentra o que antes ficava na coluna da esquerda: plano e variação
 * abrem em menu, não em lista fixa, para o campo ficar com a largura inteira da janela.
 */
export default function Cabecalho({
  estado: e,
  esquema,
  reproduzindo,
  aoSalvar,
  aoIrEtapa,
  aoNovaEtapa,
  aoExcluirEtapa,
  aoAba,
  aoRotulos,
  aoSelecionarEsquema,
  aoNovoPlano,
  aoAcaoPlano,
  aoSelecionarVariacao,
  aoExcluirVariacao,
  aoNovaVariacao,
}: {
  estado: Estado;
  esquema: Esquema;
  reproduzindo: boolean;
  aoSalvar: () => void;
  aoIrEtapa: (indice: number) => void;
  aoNovaEtapa: () => void;
  aoExcluirEtapa: () => void;
  aoAba: (aba: Aba) => void;
  aoRotulos: (valor: Estado["rotulos"]) => void;
  aoSelecionarEsquema: (id: number) => void;
  aoNovoPlano: () => void;
  aoAcaoPlano: (acao: AcaoPlano) => void;
  aoSelecionarVariacao: (id: number) => void;
  aoExcluirVariacao: (esquema: Esquema, variacao: Esquema["variacoes"][number]) => void;
  aoNovaVariacao: () => void;
}) {
  const drawerEm = (aba: Aba) => e.inspectorAberto && (e.selecao || e.inspectorFixado) && e.aba === aba;

  const planos: ItemMenu[] = e.esquemas.map((p) => ({
    rotulo: p.nome,
    extra: p.formacao,
    ativo: p.id === e.esquemaId,
    aoEscolher: () => aoSelecionarEsquema(p.id),
  }));
  planos.push({ rotulo: "Novo plano", aoEscolher: aoNovoPlano });

  const acoes: ItemMenu[] = [
    { rotulo: "Editar dados", aoEscolher: () => aoAcaoPlano("editar") },
    { rotulo: "Duplicar plano", aoEscolher: () => aoAcaoPlano("duplicar") },
    { rotulo: "Recarregar salvo", aoEscolher: () => aoAcaoPlano("recarregar") },
    ...ROTULOS.filter((r) => r.valor !== "arquetipo" || esquema.pro_clubs).map((r) => ({
      rotulo: r.nome,
      ativo: e.rotulos === r.valor,
      aoEscolher: () => aoRotulos(r.valor),
    })),
    { rotulo: "Excluir plano", perigo: true, aoEscolher: () => aoAcaoPlano("excluir") },
  ];

  const atual = e.variacao!;
  const variacoes: ItemMenu[] = esquema.variacoes.map((v) => ({
    rotulo: v.nome,
    ativo: v.id === e.variacaoId,
    aoEscolher: () => aoSelecionarVariacao(v.id),
  }));
  variacoes.push({ rotulo: "Nova variação", aoEscolher: aoNovaVariacao });
  if (atual.chave === "custom") {
    const guardada = esquema.variacoes.find((v) => v.id === e.variacaoId);
    if (guardada) {
      variacoes.push({
        rotulo: `Excluir "${atual.nome}"`,
        perigo: true,
        aoEscolher: () => aoExcluirVariacao(esquema, guardada),
      });
    }
  }

  return (
    <div className="board-cabecalho">
      <Menu
        className="plano-menu"
        itens={planos}
        gatilho={({ aberto, alternar }) => (
          <button
            type="button"
            className={"plano-gatilho" + (aberto ? " plano-gatilho-aberto" : "")}
            aria-haspopup="menu"
            aria-expanded={aberto}
            onClick={alternar}
          >
            <span className="board-titulo-grupo">
              <span className="board-titulo">{esquema.nome}</span>
              <span className="board-meta">
                <span className="board-formacao">{esquema.formacao}</span>
                <span className="board-meta-sep">·</span>
                <span>{(GLIFO_TIPO[esquema.tipo] || "") + " " + (ROTULO_TIPO[esquema.tipo] || esquema.tipo)}</span>
                {esquema.pro_clubs && <span className="etiqueta-pro">PRO</span>}
              </span>
            </span>
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M6 9l6 6 6-6" />
            </svg>
          </button>
        )}
      />

      <Menu
        itens={acoes}
        gatilho={({ aberto, alternar }) => (
          <button
            type="button"
            className={"btn btn-fantasma btn-icone btn-mini" + (aberto ? " btn-ligado" : "")}
            title="Ações do plano"
            aria-label="Ações do plano"
            aria-haspopup="menu"
            aria-expanded={aberto}
            onClick={alternar}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <path d="M5 12h.01M12 12h.01M19 12h.01" />
            </svg>
          </button>
        )}
      />

      <div className="board-sep"></div>

      <div className="jogada">
        <span className="jogada-rotulo">Variação</span>
        <Menu
          itens={variacoes}
          gatilho={({ aberto, alternar }) => (
            <button
              type="button"
              className={"jogada-seletor" + (aberto ? " jogada-seletor-aberto" : "")}
              aria-haspopup="menu"
              aria-expanded={aberto}
              onClick={alternar}
            >
              <span>{atual.nome}</span>
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M6 9l6 6 6-6" />
              </svg>
            </button>
          )}
        />
      </div>

      <Etapas
        total={e.quadros.length}
        atual={e.etapa}
        reproduzindo={reproduzindo}
        aoIr={aoIrEtapa}
        aoNova={aoNovaEtapa}
        aoExcluir={aoExcluirEtapa}
      />

      <div className={"gravacao" + (e.sujo ? " gravacao-suja" : "")} role="status">
        {e.sujo ? "Alterações não salvas" : "Salvo"}
      </div>
      {e.sujo && (
        <button className="btn btn-primario btn-mini" type="button" onClick={aoSalvar}>
          Salvar
        </button>
      )}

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
