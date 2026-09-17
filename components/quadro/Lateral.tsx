import type { Esquema } from "@/lib/esquemas";
import type { Estado } from "@/lib/quadro/estado";
import Menu from "./Menu";
import { FILTROS, GLIFO_TIPO, ROTULO_TIPO } from "./rotulos";

export type AcaoPlano = "recarregar" | "editar" | "duplicar" | "excluir";

type Props = {
  estado: Estado;
  aoFiltrar: (valor: string) => void;
  aoNovoPlano: () => void;
  aoAcaoPlano: (acao: AcaoPlano) => void;
  aoSelecionarEsquema: (id: number) => void;
  aoSelecionarVariacao: (id: number) => void;
  aoExcluirVariacao: (esquema: Esquema, variacao: Esquema["variacoes"][number]) => void;
  aoNovaVariacao: () => void;
};

function Icone({ d }: { d: string }) {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

const ICONES = {
  novo: "M12 5v14M5 12h14",
  editar: "M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4",
  duplicar: "M8 8h11v11H8zM5 16V5h11",
  mais: "M5 12h.01M12 12h.01M19 12h.01",
};

export default function Lateral({
  estado,
  aoFiltrar,
  aoNovoPlano,
  aoAcaoPlano,
  aoSelecionarEsquema,
  aoSelecionarVariacao,
  aoExcluirVariacao,
  aoNovaVariacao,
}: Props) {
  const { esquemas, erroCarga, carregado } = estado;
  const vazio = carregado && !erroCarga && !esquemas.length;
  let mensagem: string | null = null;
  if (erroCarga) mensagem = erroCarga;
  else if (!carregado) mensagem = "Carregando...";
  else if (vazio) mensagem = estado.filtro ? "Nenhum plano com este filtro." : "Nenhum plano ainda.";

  const linhaVariacao = (esquema: Esquema, v: Esquema["variacoes"][number]) => {
    const ativa = v.id === estado.variacaoId;
    return (
      <div key={v.id} className="variacao-linha">
        <button
          type="button"
          className={"variacao" + (ativa ? " variacao-ativa" : "")}
          aria-current={ativa ? "true" : undefined}
          onClick={() => aoSelecionarVariacao(v.id)}
        >
          <span className="variacao-nome">{v.nome}</span>
        </button>
        {ativa && estado.sujo && <span className="variacao-suja" title="Alterações não salvas"></span>}
        {v.chave === "custom" && (
          <button
            type="button"
            className="variacao-excluir"
            title="Excluir variação"
            aria-label={`Excluir variação ${v.nome}`}
            onClick={() => aoExcluirVariacao(esquema, v)}
          >
            ×
          </button>
        )}
      </div>
    );
  };

  return (
    <aside id="lateral" className={"lateral" + (estado.gaveta ? " lateral-aberta" : "")}>
      <div className="lateral-topo">
        <span className="lateral-titulo">Planos táticos</span>
        <span className="contagem">{esquemas.length}</span>
        <button type="button" className="btn btn-fantasma btn-icone btn-mini" title="Novo plano" aria-label="Novo plano" onClick={aoNovoPlano}>
          <Icone d={ICONES.novo} />
        </button>
      </div>
      <div className="filtros">
        <div className="segmento" role="group" aria-label="Filtrar por tipo">
          {FILTROS.map((valor) => (
            <button
              key={valor}
              type="button"
              className={estado.filtro === valor ? "ativo" : ""}
              aria-pressed={estado.filtro === valor}
              title={valor ? ROTULO_TIPO[valor] : "Todos os tipos"}
              aria-label={valor ? ROTULO_TIPO[valor] : "Todos os tipos"}
              onClick={() => aoFiltrar(valor)}
            >
              {valor ? GLIFO_TIPO[valor] : "Todos"}
            </button>
          ))}
        </div>
      </div>
      {mensagem !== null ? (
        <div className={"estado" + (erroCarga ? " erro" : "")}>
          <p>{mensagem}</p>
          {vazio && !estado.filtro && (
            <button type="button" className="btn btn-mini" onClick={aoNovoPlano}>
              Criar o primeiro plano
            </button>
          )}
        </div>
      ) : (
        <nav className="lista">
          {esquemas.map((esquema) => {
            const aberto = esquema.id === estado.esquemaId;
            const fixas = esquema.variacoes.filter((v) => v.chave !== "custom");
            const personalizadas = esquema.variacoes.filter((v) => v.chave === "custom");
            return (
              <div key={esquema.id} className={"item" + (aberto ? " item-atual" : "")}>
                <button
                  type="button"
                  className="item-cabecalho"
                  aria-expanded={aberto}
                  onClick={() => aoSelecionarEsquema(esquema.id)}
                >
                  <span className="item-nome">{esquema.nome}</span>
                  <span className="item-meta">
                    <span className="item-formacao">{esquema.formacao}</span>
                    <span className="item-sep"></span>
                    <span className="item-tipo">
                      {(GLIFO_TIPO[esquema.tipo] || "") + " " + (ROTULO_TIPO[esquema.tipo] || esquema.tipo)}
                    </span>
                  </span>
                </button>
                {aberto && (
                  <>
                    <div className="item-acoes">
                      <button type="button" className="btn btn-fantasma btn-mini" onClick={() => aoAcaoPlano("editar")}>
                        <Icone d={ICONES.editar} />
                        Editar
                      </button>
                      <button type="button" className="btn btn-fantasma btn-mini" onClick={() => aoAcaoPlano("duplicar")}>
                        <Icone d={ICONES.duplicar} />
                        Duplicar
                      </button>
                      <Menu
                        className="item-mais"
                        borda="direita"
                        itens={[
                          { rotulo: "Recarregar salvo", aoEscolher: () => aoAcaoPlano("recarregar") },
                          { rotulo: "Excluir plano", perigo: true, aoEscolher: () => aoAcaoPlano("excluir") },
                        ]}
                        gatilho={({ aberto, alternar }) => (
                          <button
                            type="button"
                            className={"btn btn-fantasma btn-icone btn-mini" + (aberto ? " btn-ligado" : "")}
                            title="Mais ações"
                            aria-label="Mais ações do plano"
                            aria-haspopup="menu"
                            aria-expanded={aberto}
                            onClick={alternar}
                          >
                            <Icone d={ICONES.mais} />
                          </button>
                        )}
                      />
                    </div>
                    <div className="variacoes">
                      {fixas.map((v) => linhaVariacao(esquema, v))}
                      {personalizadas.length > 0 && (
                        <div className="variacoes-custom">{personalizadas.map((v) => linhaVariacao(esquema, v))}</div>
                      )}
                      <button type="button" className="variacao variacao-nova" onClick={aoNovaVariacao}>
                        <span className="variacao-nome">Nova variação</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </nav>
      )}
    </aside>
  );
}
