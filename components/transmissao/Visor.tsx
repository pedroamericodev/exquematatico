"use client";

import { useRef } from "react";
import Marca from "@/components/Marca";
import Campo, { SEM_ACOES } from "@/components/quadro/Campo";
import { estadoInicial, type Variacao } from "@/lib/quadro/estado";
import { useCanal, useEnviarCursor } from "./canal";
import Cursores from "./Cursores";

/** Exibição de uma transmissão para quem tem o link: só olha, e o cursor aparece para os outros. */
export default function Visor({ token, ativa }: { token: string; ativa: boolean }) {
  const campoRef = useRef<HTMLDivElement>(null);
  const canal = useCanal(ativa ? `/api/transmissao/${token}/eventos` : null);
  useEnviarCursor(ativa ? token : null, canal.eu, campoRef);

  const { cena } = canal;
  const encerrada = !ativa || canal.encerrada;
  const assistindo = canal.pessoas.filter((p) => !p.dono).length;

  let mensagem = "";
  if (encerrada) mensagem = "Transmissão encerrada. Peça um link novo a quem está apresentando.";
  else if (!cena) mensagem = "Aguardando o apresentador abrir um plano.";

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
          <span className="plano-tag">Somente exibição</span>
        </div>
      </header>
      <main className="app visor">
        <section className="palco">
          {mensagem ? (
            <p className="estado">{mensagem}</p>
          ) : (
            <div className="workspace">
              <Campo
                estado={{
                  ...estadoInicial,
                  // A cena traz só o que se vê; id e chave, que o campo não usa, não vêm do servidor.
                  variacao: {
                    ...cena!.variacao,
                    bola: cena!.variacao.bola ?? { x: 50, y: 50 },
                  } as unknown as Variacao,
                }}
                campoRef={campoRef}
                // Nenhum gesto altera o campo; gravar exigiria sessão de conta, que o visitante não tem.
                acoes={SEM_ACOES}
                animando={cena!.animando}
                // A cena não traz o plano inteiro; o glifo aparece porque o arquétipo vem no jogador.
                proClubs
                sobreposicao={<Cursores pessoas={canal.pessoas} cursores={canal.cursores} euId={canal.eu?.id} />}
              />
            </div>
          )}
        </section>
      </main>
    </>
  );
}
