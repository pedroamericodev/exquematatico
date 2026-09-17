import type { NextRequest } from "next/server";
import { enderecoDaApp } from "@/lib/email";
import { ErroValidacao } from "@/lib/regras";
import { erro, lerCorpo } from "@/lib/rota";
import { bloqueado, MENSAGEM_BLOQUEIO, registrarFalha } from "@/lib/tentativas";
import { mandarLinkDeRedefinicao, redefinirSenha } from "@/lib/usuarios";

const texto = (corpo: Record<string, unknown> | null, campo: string) =>
  typeof corpo?.[campo] === "string" ? (corpo[campo] as string) : "";

/** Pede o link de redefinição. Responde igual para email com e sem conta. */
export async function POST(req: NextRequest) {
  if (bloqueado(req, "recuperacao")) return erro(429, MENSAGEM_BLOQUEIO);
  // Aqui todo pedido conta, não só o que falha: o limite é contra varrer emails e contra usar a
  // app como disparadora de mensagens.
  registrarFalha(req, "recuperacao");

  const email = texto((await lerCorpo(req)) as Record<string, unknown> | null, "email");
  try {
    await mandarLinkDeRedefinicao(email, enderecoDaApp(req.nextUrl.origin));
  } catch (e) {
    console.error(e);
    return erro(500, "Não foi possível enviar o email. Tente de novo em alguns minutos.");
  }
  return new Response(null, { status: 204 });
}

/** Aplica a senha nova com o token do link. */
export async function PATCH(req: NextRequest) {
  if (bloqueado(req, "redefinicao")) return erro(429, MENSAGEM_BLOQUEIO);

  const corpo = (await lerCorpo(req)) as Record<string, unknown> | null;
  try {
    await redefinirSenha(texto(corpo, "token"), texto(corpo, "senha"));
  } catch (e) {
    if (e instanceof ErroValidacao) {
      registrarFalha(req, "redefinicao");
      return erro(400, e.message);
    }
    throw e;
  }
  return new Response(null, { status: 204 });
}

export {
  metodoNaoPermitido as GET,
  metodoNaoPermitido as PUT,
  metodoNaoPermitido as DELETE,
} from "@/lib/rota";
