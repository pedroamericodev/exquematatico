import { erro, rota } from "@/lib/rota";
import { fluxoSse } from "@/lib/sse";
import { conectar, MENSAGEM_ENCERRADA, sessaoDoDono } from "@/lib/transmissao";

/** Canal do dono: presença e cursores de quem assiste. */
export const GET = rota(
  async (req, _params, usuario) => {
    const sessao = sessaoDoDono(usuario.id);
    if (!sessao) return erro(404, MENSAGEM_ENCERRADA);
    return fluxoSse(req.signal, (enviar, fechar) => conectar(sessao, true, enviar, fechar));
  },
  { premium: true },
);
