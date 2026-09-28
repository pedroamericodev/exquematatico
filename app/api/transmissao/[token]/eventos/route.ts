import type { NextRequest } from "next/server";
import { erro } from "@/lib/rota";
import { fluxoSse } from "@/lib/sse";
import { conectar, linkDeEdicao, lotada, MENSAGEM_ENCERRADA, sessaoPorToken } from "@/lib/transmissao";

/** Canal do visitante, sem conta: o token do link é a única credencial e diz se ele pode editar. */
export async function GET(req: NextRequest, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const sessao = sessaoPorToken(token);
  if (!sessao) return erro(404, MENSAGEM_ENCERRADA);
  if (lotada(sessao)) return erro(429, "Esta transmissão já está com o máximo de visitantes.");
  return fluxoSse(req.signal, (enviar, fechar) => conectar(sessao, false, enviar, fechar, linkDeEdicao(sessao, token)));
}
