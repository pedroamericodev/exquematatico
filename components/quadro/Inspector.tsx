import { useEffect, useRef } from "react";
import { corDoTime } from "@/lib/campo";
import type { Esquema } from "@/lib/esquemas";
import { ARQUETIPOS_POR_CLASSE } from "@/lib/dominio";
import { ehMarcacao, TIMES, type Estado, type Time, type Variacao } from "@/lib/quadro/estado";
import IconeArquetipo from "./arquetipos";
import { nomeDaEtapa } from "./Etapas";
import { ROTULO_TIPO } from "./rotulos";

const DIMENSAO_CAMPO = "105 × 68 m";

export type AcoesInspector = {
  alterar: (mutar: (v: Variacao) => Partial<Estado> | void) => void;
  selecionar: (camada: Time, indice: number) => void;
  toast: (texto: string) => void;
  aoBanco: (time: Time, indice: number) => void;
  escalar: (time: Time, indice: number) => void;
  adicionarJogador: (time: Time) => void;
  /** Manda para o campo todos os reservas que couberem. */
  escalarBanco: (time: Time) => void;
  removerMarcacao: () => void;
  abrir: (aba: "contexto" | "banco") => void;
  mostrarAba: (aba: "contexto" | "banco") => void;
  fechar: () => void;
};

/**
 * Input que confirma no evento nativo `change` (blur, Enter ou seta do spinner), como o MVP.
 * O onChange do React dispara a cada tecla; aqui cada tecla viraria uma entrada no histórico.
 */
function Entrada({
  valor,
  aoConfirmar,
  ...props
}: { valor: string; aoConfirmar: (el: HTMLInputElement) => void } & React.InputHTMLAttributes<HTMLInputElement>) {
  const ref = useRef<HTMLInputElement>(null);
  const confirmar = useRef(aoConfirmar);
  useEffect(() => {
    confirmar.current = aoConfirmar;
  });
  useEffect(() => {
    const el = ref.current!;
    const ouvir = () => confirmar.current(el);
    el.addEventListener("change", ouvir);
    return () => el.removeEventListener("change", ouvir);
  }, []);
  // Desfazer ou trocar de seleção muda o valor sem remontar o input.
  useEffect(() => {
    ref.current!.value = valor;
  }, [valor]);
  return <input ref={ref} defaultValue={valor} {...props} />;
}

function rotuloContexto(e: Estado): { texto: string; cor: string } {
  const s = e.selecao;
  const v = e.variacao;
  if (!s || !v) return { texto: "Contexto", cor: "var(--line-3)" };
  if (s.camada === "casa") return { texto: "Jogador · casa", cor: "var(--casa)" };
  if (s.camada === "visitante") return { texto: "Jogador · adversário", cor: "var(--adversario)" };
  if (s.camada === "bola") return { texto: "Bola", cor: "var(--chalk)" };
  if (s.camada === "desenhos") {
    const d = v.desenhos[s.indice];
    const texto = d?.tipo === "passe" ? "Passe" : d?.tipo === "livre" ? "Desenho livre" : "Movimentação";
    return { texto, cor: "var(--chalk)" };
  }
  if (s.camada === "zonas") return { texto: "Zona", cor: corDoTime(v.zonas[s.indice]?.time ?? "neutra") };
  return { texto: "Nota", cor: "var(--chalk)" };
}

function PainelJogador({
  v,
  time,
  indice,
  proClubs,
  acoes,
}: {
  v: Variacao;
  time: Time;
  indice: number;
  proClubs: boolean;
  acoes: AcoesInspector;
}) {
  const jogador = v[time][indice];
  return (
    <div className="painel">
      <div className="sel-cabecalho">
        <span className={`sel-ficha ficha-${time}`}>
          <span className="ficha-anel">
            <span className="ficha-miolo">{jogador.numero}</span>
          </span>
        </span>
        <div>
          <div className="sel-papel-titulo">{jogador.papel}</div>
          {proClubs && jogador.arquetipo && (
            <div className="sel-arquetipo">
              <IconeArquetipo arquetipo={jogador.arquetipo} tamanho={13} />
              {jogador.arquetipo}
            </div>
          )}
          <div className="sel-coord">
            {jogador.em_campo ? `x ${jogador.x!.toFixed(1)}   y ${jogador.y!.toFixed(1)}` : "no banco"}
          </div>
        </div>
      </div>
      <div className="campos">
        <label className="campo-numero">
          <span className="rotulo">Número</span>
          <Entrada
            type="number"
            min="1"
            max="99"
            valor={String(jogador.numero)}
            aoConfirmar={(el) => {
              const novo = Number(el.value);
              if (!Number.isInteger(novo) || novo < 1 || novo > 99) {
                acoes.toast("O número deve ser um inteiro entre 1 e 99.");
                el.value = String(jogador.numero);
                return;
              }
              if (v[time].some((j, i) => i !== indice && j.numero === novo)) {
                acoes.toast("Já existe um jogador com esse número neste time.");
                el.value = String(jogador.numero);
                return;
              }
              acoes.alterar((c) => {
                c[time][indice].numero = novo;
              });
            }}
          />
        </label>
        <label className="campo-papel">
          <span className="rotulo">Papel</span>
          <Entrada
            type="text"
            maxLength={12}
            valor={jogador.papel}
            aoConfirmar={(el) => {
              const texto = el.value.trim().toUpperCase();
              if (!texto) {
                el.value = jogador.papel;
                return;
              }
              acoes.alterar((c) => {
                c[time][indice].papel = texto;
              });
            }}
          />
        </label>
      </div>
      {proClubs && (
        <label className="bloco">
          <span className="rotulo">Arquétipo</span>
          <select
            value={jogador.arquetipo ?? ""}
            onChange={(ev) => {
              const valor = ev.target.value || null;
              acoes.alterar((c) => {
                c[time][indice].arquetipo = valor;
              });
            }}
          >
            <option value="">Sem arquétipo</option>
            {Object.entries(ARQUETIPOS_POR_CLASSE).map(([classe, nomes]) => (
              <optgroup key={classe} label={classe}>
                {nomes.map((nome) => (
                  <option key={nome} value={nome}>
                    {nome}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
      )}
      <div className="acoes-linha bloco">
        <button
          className="btn btn-mini"
          type="button"
          onClick={() => (jogador.em_campo ? acoes.aoBanco(time, indice) : acoes.escalar(time, indice))}
        >
          {jogador.em_campo ? "Ao banco" : "Escalar"}
        </button>
        <button
          className="btn btn-mini btn-icone btn-perigo"
          type="button"
          title="Excluir jogador"
          aria-label="Excluir jogador"
          onClick={() =>
            acoes.alterar((c) => {
              c[time].splice(indice, 1);
              return { selecao: null };
            })
          }
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
            <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
          </svg>
        </button>
      </div>
    </div>
  );
}

function PainelMarcacao({ e, acoes }: { e: Estado; acoes: AcoesInspector }) {
  const s = e.selecao!;
  const v = e.variacao!;
  let meta = "";
  let extra: React.ReactNode = null;

  if (s.camada === "desenhos") {
    const d = v.desenhos[s.indice];
    meta = `de   x ${d.x1.toFixed(1)}   y ${d.y1.toFixed(1)}\n` + `até  x ${d.x2.toFixed(1)}   y ${d.y2.toFixed(1)}`;
  }
  if (s.camada === "zonas") {
    const z = v.zonas[s.indice];
    meta = `x ${z.x.toFixed(1)}   y ${z.y.toFixed(1)}\n` + `l ${z.largura.toFixed(1)}   a ${z.altura.toFixed(1)}`;
    extra = (
      <div className="bloco">
        <span className="rotulo">Atribuição</span>
        <div className="segmento">
          {(
            [
              ["casa", "Casa"],
              ["visitante", "Adversário"],
              ["neutra", "Neutra"],
            ] as const
          ).map(([valor, rotulo]) => (
            <button
              key={valor}
              type="button"
              className={z.time === valor ? "ativo" : ""}
              onClick={() =>
                acoes.alterar((c) => {
                  c.zonas[s.indice].time = valor;
                })
              }
            >
              {rotulo}
            </button>
          ))}
        </div>
      </div>
    );
  }
  if (s.camada === "anotacoes") {
    const a = v.anotacoes[s.indice];
    meta = `x ${a.x.toFixed(1)}   y ${a.y.toFixed(1)}`;
    extra = (
      <label className="bloco">
        <span className="rotulo">Texto</span>
        <Entrada
          type="text"
          maxLength={40}
          valor={a.texto}
          aoConfirmar={(el) => {
            const texto = el.value.trim();
            if (!texto) {
              el.value = a.texto;
              return;
            }
            acoes.alterar((c) => {
              c.anotacoes[s.indice].texto = texto;
            });
          }}
        />
      </label>
    );
  }

  return (
    <div className="painel">
      <div className="meta-mono">{meta}</div>
      {extra}
      <button type="button" className="btn btn-mini btn-perigo bloco btn-cheio" onClick={acoes.removerMarcacao}>
        Excluir marcação
      </button>
    </div>
  );
}

function PainelBola({ v, acoes }: { v: Variacao; acoes: AcoesInspector }) {
  return (
    <div className="painel">
      <div className="meta-mono">{`x ${v.bola.x.toFixed(1)}   y ${v.bola.y.toFixed(1)}`}</div>
      <button
        type="button"
        className="btn btn-mini bloco btn-cheio"
        onClick={() =>
          acoes.alterar((c) => {
            c.bola = { x: 50, y: 50 };
          })
        }
      >
        Recolocar no centro
      </button>
    </div>
  );
}

function PainelBanco({ e, acoes }: { e: Estado; acoes: AcoesInspector }) {
  const v = e.variacao!;
  return (
    <div>
      {TIMES.map((time) => {
        const reservas = v[time].map((jogador, indice) => ({ jogador, indice })).filter((r) => !r.jogador.em_campo);
        const n = reservas.length;
        return (
          <section key={time} className="secao">
            <header className="secao-cabecalho">
              <span className={`banco-marca banco-marca-${time}`}></span>
              <h3 className="secao-titulo">{time === "casa" ? "Casa" : "Adversário"}</h3>
              <span className="secao-meta">
                {n} {n === 1 ? "jogador" : "jogadores"}
              </span>
            </header>
            {n === 0 ? (
              <p className="secao-vazia">Nenhum jogador no banco.</p>
            ) : (
              <div className="banco-lista">
                {reservas.map(({ jogador, indice }) => (
                  <button
                    key={indice}
                    type="button"
                    className={
                      "banco-item" + (e.selecao?.camada === time && e.selecao.indice === indice ? " banco-item-ativo" : "")
                    }
                    onClick={() => acoes.selecionar(time, indice)}
                  >
                    <span className={`banco-disco banco-disco-${time}`}>{jogador.numero}</span>
                    <span className="banco-papel">{jogador.papel}</span>
                  </button>
                ))}
              </div>
            )}
            <div className="secao-acoes">
              <button type="button" className="btn btn-fantasma btn-mini" onClick={() => acoes.adicionarJogador(time)}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                  <path d="M12 5v14M5 12h14" />
                </svg>
                Adicionar jogador
              </button>
              {n > 0 && (
                <button type="button" className="btn btn-fantasma btn-mini" onClick={() => acoes.escalarBanco(time)}>
                  Escalar todos
                </button>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}

/** Sem seleção, o Contexto descreve o plano e a etapa em edição. */
function PainelPlano({ e, esquema }: { e: Estado; esquema: Esquema }) {
  const v = e.variacao!;
  const emCampo = (time: Time) => v[time].filter((j) => j.em_campo).length;
  const linhas: [string, string][] = [
    ["Campo", DIMENSAO_CAMPO],
    ["Formação", esquema.formacao],
    ["Tipo", ROTULO_TIPO[esquema.tipo] || esquema.tipo],
    ["Variação", v.nome],
    ["Etapa", `${nomeDaEtapa(e.etapa)} · ${e.etapa + 1}/${e.quadros.length}`],
    ["Em campo", `${emCampo("casa")} × ${emCampo("visitante")}`],
  ];
  return (
    <div>
      <section className="secao">
        <header className="secao-cabecalho">
          <h3 className="secao-titulo">Plano</h3>
        </header>
        <dl className="propriedades">
          {linhas.map(([rotulo, valor]) => (
            <div key={rotulo} className="propriedade">
              <dt>{rotulo}</dt>
              <dd>{valor}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section className="secao">
        <header className="secao-cabecalho">
          <h3 className="secao-titulo">Observações</h3>
        </header>
        {esquema.anotacoes?.trim() ? (
          <p className="secao-texto">{esquema.anotacoes}</p>
        ) : (
          <p className="secao-vazia">Sem observações. Edite o plano para anotar.</p>
        )}
      </section>
      <section className="secao">
        <header className="secao-cabecalho">
          <h3 className="secao-titulo">Seleção</h3>
        </header>
        <p className="secao-vazia">Nada selecionado. Toque num jogador, na bola ou numa marcação do campo.</p>
      </section>
    </div>
  );
}

function Corpo({ e, esquema, acoes }: { e: Estado; esquema: Esquema; acoes: AcoesInspector }) {
  if (e.aba === "banco") return <PainelBanco e={e} acoes={acoes} />;
  const s = e.selecao;
  const v = e.variacao!;
  if (!s) return <PainelPlano e={e} esquema={esquema} />;
  // Quem está em campo edita no popover da ficha; aqui só o reserva, que não tem ficha.
  if (s.camada === "casa" || s.camada === "visitante") {
    if (v[s.camada][s.indice]?.em_campo) return <PainelPlano e={e} esquema={esquema} />;
    return <PainelJogador v={v} time={s.camada} indice={s.indice} proClubs={esquema.pro_clubs} acoes={acoes} />;
  }
  if (s.camada === "bola") return <PainelBola v={v} acoes={acoes} />;
  return ehMarcacao(s.camada) ? <PainelMarcacao e={e} acoes={acoes} /> : null;
}

/** Drawer sobreposto ao campo, aberto pelo cabeçalho ou por uma seleção: o campo não muda de tamanho. */
export default function Inspector({ estado: e, esquema, acoes }: { estado: Estado; esquema: Esquema; acoes: AcoesInspector }) {
  const aberto = e.inspectorAberto && (e.selecao || e.inspectorFixado);
  const rotulo = rotuloContexto(e);
  return (
    <aside className={"inspector" + (aberto ? " inspector-aberto" : "")} aria-hidden={!aberto}>
      <div className="inspector-abas" role="tablist">
        <button
          className={"aba" + (e.aba === "contexto" ? " aba-ativa" : "")}
          type="button"
          role="tab"
          aria-selected={e.aba === "contexto"}
          onClick={() => acoes.mostrarAba("contexto")}
        >
          <span className="aba-ponto" style={{ background: rotulo.cor }}></span>
          <span>{rotulo.texto}</span>
        </button>
        <button
          className={"aba" + (e.aba === "banco" ? " aba-ativa" : "")}
          type="button"
          role="tab"
          aria-selected={e.aba === "banco"}
          onClick={() => acoes.abrir("banco")}
        >
          Banco
        </button>
        <button className="inspector-fechar" type="button" aria-label="Fechar painel" onClick={acoes.fechar}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
      <div className="inspector-corpo">
        <Corpo e={e} esquema={esquema} acoes={acoes} />
      </div>
    </aside>
  );
}
