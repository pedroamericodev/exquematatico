import { useEffect, useRef } from "react";
import { corDoTime } from "@/lib/campo";
import { ehMarcacao, TIMES, type Estado, type Time, type Variacao } from "@/lib/quadro/estado";

export type AcoesInspector = {
  alterar: (mutar: (v: Variacao) => Partial<Estado> | void) => void;
  selecionar: (camada: Time, indice: number) => void;
  toast: (texto: string) => void;
  aoBanco: (time: Time, indice: number) => void;
  escalar: (time: Time, indice: number) => void;
  adicionarJogador: (time: Time) => void;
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
    return { texto: d && d.tipo === "passe" ? "Passe" : "Movimentação", cor: "var(--chalk)" };
  }
  if (s.camada === "zonas") return { texto: "Zona", cor: corDoTime(v.zonas[s.indice]?.time ?? "neutra") };
  return { texto: "Nota", cor: "var(--chalk)" };
}

function PainelJogador({ v, time, indice, acoes }: { v: Variacao; time: Time; indice: number; acoes: AcoesInspector }) {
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
      <div className="acoes-linha">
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
          aria-label="Excluir jogador"
          onClick={() => {
            if (!confirm(`Excluir o jogador ${jogador.numero} do time?`)) return;
            acoes.alterar((c) => {
              c[time].splice(indice, 1);
              return { selecao: null };
            });
          }}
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
      <div style={{ marginTop: "13px" }}>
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
      <label style={{ display: "block", marginTop: "13px" }}>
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
      <button
        type="button"
        className="btn btn-mini"
        style={{ width: "100%", marginTop: "13px" }}
        onClick={acoes.removerMarcacao}
      >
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
        className="btn btn-mini"
        style={{ width: "100%", marginTop: "13px" }}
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
        return (
          <div key={time} className="banco-time">
            <div className="banco-cabecalho">
              <span className={`banco-marca banco-marca-${time}`}></span>
              <span className="banco-titulo">{time === "casa" ? "Casa" : "Adversário"}</span>
              <span className="contagem">{reservas.length}</span>
            </div>
            <div className="banco-lista">
              {reservas.length === 0 && <div className="banco-vazio">Banco vazio.</div>}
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
              <button type="button" className="link-acao" onClick={() => acoes.adicionarJogador(time)}>
                Adicionar jogador
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Corpo({ e, acoes }: { e: Estado; acoes: AcoesInspector }) {
  if (e.aba === "banco") return <PainelBanco e={e} acoes={acoes} />;
  const s = e.selecao;
  const v = e.variacao!;
  if (!s) {
    return <p className="estado">Nada selecionado. Toque num jogador, na bola ou numa marcação do campo.</p>;
  }
  if (s.camada === "casa" || s.camada === "visitante") {
    return <PainelJogador v={v} time={s.camada} indice={s.indice} acoes={acoes} />;
  }
  if (s.camada === "bola") return <PainelBola v={v} acoes={acoes} />;
  return ehMarcacao(s.camada) ? <PainelMarcacao e={e} acoes={acoes} /> : null;
}

export default function Inspector({ estado: e, acoes }: { estado: Estado; acoes: AcoesInspector }) {
  const aberto = e.inspectorAberto && (e.selecao || e.inspectorFixado);
  const rotulo = rotuloContexto(e);
  return (
    <>
      <div className="calha">
        <button type="button" aria-label="Abrir inspector" onClick={() => acoes.abrir("contexto")}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
            <path d="M4 20v-1a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v1" />
            <circle cx="12" cy="7.5" r="3.6" />
          </svg>
        </button>
        <button type="button" aria-label="Abrir banco" onClick={() => acoes.abrir("banco")}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
            <path d="M4 7h16M4 12h16M4 17h10" />
          </svg>
        </button>
      </div>

      <aside className={"inspector" + (aberto ? " inspector-aberto" : "")}>
        <div className="inspector-abas">
          <button
            className={"aba" + (e.aba === "contexto" ? " aba-ativa" : "")}
            type="button"
            onClick={() => acoes.mostrarAba("contexto")}
          >
            <span className="aba-ponto" style={{ background: rotulo.cor }}></span>
            <span>{rotulo.texto}</span>
          </button>
          <button
            className={"aba" + (e.aba === "banco" ? " aba-ativa" : "")}
            type="button"
            onClick={() => acoes.abrir("banco")}
          >
            Banco
          </button>
          <button className="inspector-fechar" type="button" aria-label="Recolher inspector" onClick={acoes.fechar}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
              <path d="M9 6l6 6-6 6" />
            </svg>
          </button>
        </div>
        <div className="inspector-corpo">
          <Corpo e={e} acoes={acoes} />
        </div>
      </aside>
    </>
  );
}
