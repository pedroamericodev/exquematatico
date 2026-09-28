// Lado cliente da transmissão, comum ao dono e ao visitante. Não importa o cliente da API
// (lib/api.ts): a página de exibição não carrega nenhuma chamada de escrita.
import { useEffect, useState } from "react";
import { percentualDoPonteiro } from "@/lib/campo";
import type { Cena, Cursor, Edicao, Pessoa } from "@/lib/transmissao";

export type Eu = { id: string; chave: string; nome: string; editor: boolean };
type EstadoCanal = {
  eu: Eu | null;
  pessoas: Pessoa[];
  cursores: Cursor[];
  cena: Cena;
  /** Última alteração vinda do link de editar; só o canal do dono recebe. */
  edicao: Edicao | null;
  encerrada: boolean;
};

const VAZIO: EstadoCanal = { eu: null, pessoas: [], cursores: [], cena: null, edicao: null, encerrada: false };
const INTERVALO_CURSOR_MS = 50;

/** Chama `enviar` no máximo a cada `ms`, sempre com o valor mais recente. */
export function limitador<T>(ms: number, enviar: (valor: T) => void) {
  let ultimo = 0;
  let pendente: T;
  let agendado = false;
  return (valor: T) => {
    pendente = valor;
    if (agendado) return;
    agendado = true;
    setTimeout(
      () => {
        agendado = false;
        ultimo = Date.now();
        enviar(pendente);
      },
      Math.max(0, ultimo + ms - Date.now()),
    );
  };
}

/** Assina o canal SSE; `url` null não conecta. */
export function useCanal(url: string | null): EstadoCanal {
  // O estado guarda a url de origem: trocar de canal não mostra dados do anterior.
  const [canal, setCanal] = useState<EstadoCanal & { url: string | null }>({ ...VAZIO, url: null });

  useEffect(() => {
    if (!url) return;
    const fonte = new EventSource(url);
    const atualizar = (valores: Partial<EstadoCanal>) =>
      setCanal((atual) => ({ ...(atual.url === url ? atual : { ...VAZIO, url }), ...valores }));
    const ler = (campo: "eu" | "pessoas" | "cursores" | "cena" | "edicao") => (ev: MessageEvent<string>) =>
      atualizar({ [campo]: JSON.parse(ev.data) });

    fonte.addEventListener("voce", ler("eu"));
    fonte.addEventListener("cena", ler("cena"));
    fonte.addEventListener("presenca", ler("pessoas"));
    fonte.addEventListener("cursores", ler("cursores"));
    fonte.addEventListener("edicao", ler("edicao"));
    fonte.addEventListener("encerrada", () => {
      fonte.close();
      atualizar({ encerrada: true });
    });
    // Queda de rede o EventSource refaz sozinho; resposta de erro (404, 429) fecha de vez.
    fonte.onerror = () => {
      if (fonte.readyState === EventSource.CLOSED) atualizar({ encerrada: true });
    };
    return () => fonte.close();
  }, [url]);

  return canal.url === url && url ? canal : VAZIO;
}

/** Manda a posição do ponteiro sobre o campo; fora dele, manda null e o cursor some para os outros. */
export function useEnviarCursor(token: string | null, eu: Eu | null, campoRef: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!token || !eu) return;
    const enviar = limitador(INTERVALO_CURSOR_MS, (posicao: { x: number | null; y: number | null }) => {
      fetch(`/api/transmissao/${token}/cursor`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: eu.id, chave: eu.chave, ...posicao }),
      }).catch(() => {
        // Cursor perdido não tem retry: a próxima posição substitui esta.
      });
    });
    const mover = (ev: PointerEvent) => {
      const campo = campoRef.current;
      const caixa = campo?.getBoundingClientRect();
      const dentro =
        campo &&
        caixa &&
        ev.clientX >= caixa.left &&
        ev.clientX <= caixa.right &&
        ev.clientY >= caixa.top &&
        ev.clientY <= caixa.bottom;
      enviar(dentro ? percentualDoPonteiro(campo, ev) : { x: null, y: null });
    };
    const sair = () => enviar({ x: null, y: null });
    window.addEventListener("pointermove", mover);
    document.documentElement.addEventListener("pointerleave", sair);
    return () => {
      window.removeEventListener("pointermove", mover);
      document.documentElement.removeEventListener("pointerleave", sair);
    };
  }, [token, eu, campoRef]);
}
