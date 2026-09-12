// Resposta Server-Sent Events para os Route Handlers.
const codificador = new TextEncoder();
// Comentário periódico: proxy e navegador não derrubam a conexão parada.
const PULSO_MS = 15_000;

export type Enviar = (evento: string, dados: unknown) => void;

/**
 * `abrir` recebe como emitir eventos e como fechar a conexão pelo lado do servidor, e devolve a
 * limpeza. A limpeza roda uma vez só: quando o cliente desconecta ou quando o servidor fecha.
 */
export function fluxoSse(sinal: AbortSignal, abrir: (enviar: Enviar, fechar: () => void) => () => void): Response {
  let encerrar: (cancelado: boolean) => void = () => {};
  const corpo = new ReadableStream<Uint8Array>({
    start(controle) {
      let aberto = true;
      const escrever = (texto: string) => {
        if (aberto) controle.enqueue(codificador.encode(texto));
      };
      const pulso = setInterval(() => escrever(": pulso\n\n"), PULSO_MS);
      let limpar = () => {};
      // `cancelado`: o consumidor já cancelou o stream, e fechá-lo de novo lançaria erro.
      encerrar = (cancelado) => {
        if (!aberto) return;
        aberto = false;
        clearInterval(pulso);
        sinal.removeEventListener("abort", aoAbortar);
        limpar();
        if (!cancelado) controle.close();
      };
      const aoAbortar = () => encerrar(false);
      sinal.addEventListener("abort", aoAbortar);
      limpar = abrir(
        (evento, dados) => escrever(`event: ${evento}\ndata: ${JSON.stringify(dados)}\n\n`),
        () => encerrar(false),
      );
    },
    cancel() {
      encerrar(true);
    },
  });
  return new Response(corpo, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      // no-transform: compressão no caminho seguraria os eventos até juntar bytes.
      "cache-control": "no-cache, no-transform",
      "x-accel-buffering": "no",
    },
  });
}
