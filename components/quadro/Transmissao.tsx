import { useEffect, useState } from "react";
import { limitador, useCanal, useEnviarCursor } from "@/components/transmissao/canal";
import Cursores from "@/components/transmissao/Cursores";
import { apiTransmissao } from "@/lib/api";
import type { Variacao } from "@/lib/quadro/estado";

// Arrastar uma ficha gera dezenas de alterações por segundo; quem assiste recebe até 12.
const INTERVALO_CENA_MS = 80;

/** Transmissão do dono: abre o link, publica a variação na tela e mostra os cursores de quem assiste. */
export function useTransmissao({
  plano,
  variacao,
  animando,
  campoRef,
  avisar,
  falhar,
}: {
  plano: string | null;
  variacao: Variacao | null;
  animando: boolean;
  campoRef: React.RefObject<HTMLDivElement | null>;
  avisar: (texto: string) => void;
  falhar: (e: unknown) => void;
}) {
  const [token, setToken] = useState<string | null>(null);
  const canal = useCanal(token ? "/api/transmissao/eventos" : null);
  // Sessão encerrada no servidor (reinício, outra aba que transmitiu) chega pelo canal.
  const ativa = token !== null && !canal.encerrada;
  useEnviarCursor(ativa ? token : null, canal.eu, campoRef);

  const [publicar] = useState(() =>
    limitador(INTERVALO_CENA_MS, (cena: unknown) => {
      apiTransmissao.publicar(cena).catch(() => {
        // Estado inválido no meio de uma edição (papel vazio, por exemplo) é recusado; a próxima
        // alteração válida publica de novo.
      });
    }),
  );

  useEffect(() => {
    if (ativa) publicar(plano && variacao ? { plano, variacao, animando } : null);
  }, [ativa, plano, variacao, animando, publicar]);

  async function copiar(alvo = token) {
    const link = `${location.origin}/v/${alvo}`;
    try {
      await navigator.clipboard.writeText(link);
      avisar("Link copiado. Quem abrir só assiste.");
    } catch {
      prompt("Link da transmissão:", link);
    }
  }

  async function iniciar() {
    try {
      const { token: novo } = await apiTransmissao.iniciar();
      setToken(novo);
      await copiar(novo);
    } catch (e) {
      falhar(e);
    }
  }

  async function parar() {
    setToken(null);
    try {
      await apiTransmissao.encerrar();
    } catch (e) {
      falhar(e);
    }
  }

  return {
    ativa,
    pessoas: canal.pessoas.filter((p) => !p.dono),
    iniciar,
    parar,
    copiar: () => copiar(),
    sobreposicao: ativa ? <Cursores pessoas={canal.pessoas} cursores={canal.cursores} euId={canal.eu?.id} /> : null,
  };
}

export function ControleTransmissao({ transmissao: t }: { transmissao: ReturnType<typeof useTransmissao> }) {
  if (!t.ativa) {
    return (
      <button className="btn btn-primario" type="button" onClick={t.iniciar} title="Gera um link para assistir ao quadro ao vivo, sem editar">
        Transmitir
      </button>
    );
  }
  const n = t.pessoas.length;
  return (
    <>
      <span className="ao-vivo" title={t.pessoas.map((p) => p.nome).join(", ") || "Ninguém assistindo ainda"}>
        Ao vivo · {n} {n === 1 ? "pessoa" : "pessoas"}
      </span>
      <button className="btn btn-fantasma" type="button" onClick={t.copiar}>
        Copiar link
      </button>
      <button className="btn" type="button" onClick={t.parar}>
        Parar
      </button>
    </>
  );
}
