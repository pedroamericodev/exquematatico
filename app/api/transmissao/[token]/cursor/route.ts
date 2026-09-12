import type { NextRequest } from "next/server";
import { erro, lerCorpo } from "@/lib/rota";
import { CursorIn, MENSAGEM_ENCERRADA, moverCursor } from "@/lib/transmissao";

/** Posição do cursor de quem está na sessão; a chave vem do evento `voce` do próprio canal. */
export async function POST(req: NextRequest, ctx: { params: Promise<{ token: string }> }) {
  const dados = CursorIn.safeParse(await lerCorpo(req));
  if (!dados.success) return erro(400, "Cursor inválido.");
  if (!moverCursor((await ctx.params).token, dados.data)) return erro(404, MENSAGEM_ENCERRADA);
  return new Response(null, { status: 204 });
}
