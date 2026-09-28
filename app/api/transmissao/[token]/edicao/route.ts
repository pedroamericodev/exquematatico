import type { NextRequest } from "next/server";
import { erro, lerCorpo } from "@/lib/rota";
import { EdicaoIn, editar, MENSAGEM_ENCERRADA } from "@/lib/transmissao";

/** Alteração da cena por quem abriu o link de editar; vai para o navegador do dono, não para o banco. */
export async function POST(req: NextRequest, ctx: { params: Promise<{ token: string }> }) {
  const dados = EdicaoIn.safeParse(await lerCorpo(req));
  if (!dados.success) return erro(400, "Edição inválida.");
  if (!editar((await ctx.params).token, dados.data)) return erro(404, MENSAGEM_ENCERRADA);
  return new Response(null, { status: 204 });
}
