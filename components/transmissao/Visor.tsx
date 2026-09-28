"use client";

import { useEffect, useLayoutEffect, useReducer, useRef } from "react";
import Marca from "@/components/Marca";
import Campo, { SEM_ACOES, type AcoesCampo } from "@/components/quadro/Campo";
import { geometriaDo, percentualDoPonteiro } from "@/lib/campo";
import { estadoInicial, reducer, type Camada, type Estado, type Variacao } from "@/lib/quadro/estado";
import type { Cena } from "@/lib/transmissao";
import { useCanal, useEnviarCursor } from "./canal";
import Cursores from "./Cursores";

// A cena traz só o que se vê; id e chave, que o campo não usa, não vêm do servidor.
const variacaoDa = (cena: NonNullable<Cena>) =>
  ({ ...cena.variacao, bola: cena.variacao.bola ?? { x: 50, y: 50 } }) as unknown as Variacao;

/**
 * Exibição de uma transmissão para quem tem o link. O de assistir só olha; o de editar arrasta
 * fichas, bola e marcações numa cópia local e manda o resultado ao dono, que aplica no quadro
 * dele e devolve a cena. O cursor de todos aparece para os outros.
 */
export default function Visor({ token, ativa }: { token: string; ativa: boolean }) {
  const campoRef = useRef<HTMLDivElement>(null);
  const canal = useCanal(ativa ? `/api/transmissao/${token}/eventos` : null);
  useEnviarCursor(ativa ? token : null, canal.eu, campoRef);

  const { cena, eu } = canal;
  const editor = eu?.editor ?? false;
  const [local, dispatch] = useReducer(reducer, estadoInicial);
  const localRef = useRef(local);
  // Variação e número do quadro que vieram na última cena aplicada: o que difere disso é edição.
  const base = useRef<{ variacao: Variacao | null; quadro: number }>({ variacao: null, quadro: 0 });

  useLayoutEffect(() => {
    localRef.current = local;
  });

  useEffect(() => {
    if (!editor || !cena) return;
    const e = localRef.current;
    // No meio de um gesto a cena que chega é a de antes dele; a edição mandada ao soltar a substitui.
    if (e.arrasto || e.desenho) return;
    const variacao = variacaoDa(cena);
    const s = e.selecao;
    const selecionavel = s && (s.camada === "bola" || variacao[s.camada as Exclude<Camada, "bola">][s.indice]);
    base.current = { variacao, quadro: cena.quadro };
    dispatch({ tipo: "definir", valores: { variacao, quadros: [variacao], etapa: 0, selecao: selecionavel ? s : null } });
  }, [editor, cena]);

  useEffect(() => {
    const v = local.variacao;
    if (!editor || !eu || !v || v === base.current.variacao || local.arrasto || local.desenho) return;
    base.current = { ...base.current, variacao: v };
    const { casa, visitante, bola, desenhos, zonas, anotacoes } = v;
    fetch(`/api/transmissao/${token}/edicao`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: eu.id,
        chave: eu.chave,
        quadro: base.current.quadro,
        variacao: { casa, visitante, bola, desenhos, zonas, anotacoes },
      }),
    }).catch(() => {
      // Edição perdida volta ao estado do dono na próxima cena.
    });
  }, [editor, eu, token, local.variacao, local.arrasto, local.desenho]);

  useEffect(() => {
    if (!editor) return;
    // Na window, não no campo: soltar fora do campo precisa encerrar o gesto.
    const mover = (ev: PointerEvent) => {
      const e = localRef.current;
      const campo = campoRef.current;
      if (!(e.arrasto || e.desenho) || !campo) return;
      dispatch({ tipo: "moverPonteiro", p: percentualDoPonteiro(campo, ev), geo: geometriaDo(campo), alinhar: !ev.shiftKey });
    };
    const soltar = () => dispatch({ tipo: "soltar" });
    window.addEventListener("pointermove", mover);
    window.addEventListener("pointerup", soltar);
    window.addEventListener("pointercancel", soltar);
    window.addEventListener("blur", soltar);
    return () => {
      window.removeEventListener("pointermove", mover);
      window.removeEventListener("pointerup", soltar);
      window.removeEventListener("pointercancel", soltar);
      window.removeEventListener("blur", soltar);
    };
  }, [editor]);

  const encerrada = !ativa || canal.encerrada;
  const assistindo = canal.pessoas.filter((p) => !p.dono).length;
  const editando = editor && local.variacao !== null && !cena?.animando;

  let mensagem = "";
  if (encerrada) mensagem = "Transmissão encerrada. Peça um link novo a quem está apresentando.";
  else if (!cena) mensagem = "Aguardando o apresentador abrir um plano.";

  const ponteiro = (ev: React.PointerEvent) => percentualDoPonteiro(campoRef.current!, ev);
  function arrastar(ev: React.PointerEvent, camada: Camada, indice: number, extra = {}) {
    ev.stopPropagation();
    ev.preventDefault();
    dispatch({ tipo: "iniciarArrasto", arrasto: { camada, indice, ...extra }, selecionar: true });
  }
  // Só mover: criar e apagar ficam com o dono, que tem o elenco e as ferramentas.
  const acoes: AcoesCampo = {
    ...SEM_ACOES,
    pressionarCampo: () => dispatch({ tipo: "limparSelecao" }),
    pressionarFicha: (ev, time, indice) => arrastar(ev, time, indice),
    pressionarBola: (ev) => arrastar(ev, "bola", 0),
    pressionarNota(ev, indice) {
      const a = local.variacao!.anotacoes[indice];
      const p = ponteiro(ev);
      arrastar(ev, "anotacoes", indice, { dx: p.x - a.x, dy: p.y - a.y });
    },
    pressionarMarcacao(ev, camada, indice) {
      const v = local.variacao!;
      const p = ponteiro(ev);
      const origem =
        camada === "desenhos" ? { x: v.desenhos[indice].x1, y: v.desenhos[indice].y1 } : v[camada][indice];
      arrastar(ev, camada, indice, { sub: "mover", dx: p.x - origem.x, dy: p.y - origem.y });
    },
    pressionarAlca(ev, sub) {
      ev.stopPropagation();
      ev.preventDefault();
      dispatch({ tipo: "iniciarArrasto", arrasto: { ...local.selecao!, sub }, selecionar: false });
    },
  };

  // A cópia local não tem o que salvar: sem a borda de alteração pendente do editor do dono.
  const exibido: Estado = editando ? { ...local, sujo: false } : { ...estadoInicial, variacao: cena ? variacaoDa(cena) : null };

  return (
    <>
      <header className="topo">
        <Marca />
        {cena && !encerrada && (
          <span className="visor-titulo">
            {cena.plano} · {cena.variacao.nome}
          </span>
        )}
        <div className="topo-acoes">
          {!encerrada && (
            <span className="ao-vivo">
              Ao vivo · {assistindo} {assistindo === 1 ? "pessoa" : "pessoas"}
            </span>
          )}
          <span className="plano-tag">{editor ? "Editando junto" : "Somente exibição"}</span>
        </div>
      </header>
      <main className="app visor">
        <section className="palco">
          {mensagem ? (
            <p className="estado">{mensagem}</p>
          ) : (
            <div className="workspace">
              <Campo
                estado={exibido}
                campoRef={campoRef}
                // Nada grava daqui: a edição vai ao dono, que tem a sessão de conta e o Salvar.
                acoes={editando ? acoes : SEM_ACOES}
                animando={cena!.animando}
                // A cena não traz o plano inteiro; o glifo aparece porque o arquétipo vem no jogador.
                proClubs
                sobreposicao={<Cursores pessoas={canal.pessoas} cursores={canal.cursores} euId={eu?.id} />}
              />
            </div>
          )}
        </section>
      </main>
    </>
  );
}
