import type { NextRequest } from "next/server";
import { enviarEmail } from "@/lib/email";
import { ErroValidacao } from "@/lib/regras";
import { erro, lerCorpo } from "@/lib/rota";
import { bloqueado, MENSAGEM_BLOQUEIO, registrarFalha } from "@/lib/tentativas";
import { criarRedefinicao, redefinirSenha } from "@/lib/usuarios";

const texto = (corpo: Record<string, unknown> | null, campo: string) =>
  typeof corpo?.[campo] === "string" ? (corpo[campo] as string) : "";

// O link vai por email: derivar a base do Host da requisição deixaria um atacante apontar o
// link do token para o domínio dele. Em produção o endereço é configuração.
function enderecoDaApp(req: NextRequest): string {
  const configurado = process.env.APP_URL;
  if (configurado) return configurado.replace(/\/$/, "");
  if (process.env.NODE_ENV === "production") throw new Error("APP_URL não definida.");
  return req.nextUrl.origin;
}

/** Pede o link de redefinição. Responde igual para email com e sem conta. */
export async function POST(req: NextRequest) {
  if (bloqueado(req, "recuperacao")) return erro(429, MENSAGEM_BLOQUEIO);
  // Aqui todo pedido conta, não só o que falha: o limite é contra varrer emails e contra usar a
  // app como disparadora de mensagens.
  registrarFalha(req, "recuperacao");

  const pedido = await criarRedefinicao(texto((await lerCorpo(req)) as Record<string, unknown> | null, "email"));
  if (pedido) {
    const link = `${enderecoDaApp(req)}/redefinir?token=${pedido.token}`;
    try {
      await enviarEmail(
        pedido.usuario.email,
        "Redefinir a senha do ExquemaTatico",
        `Para escolher uma senha nova, abra o link abaixo. Ele vale por 1 hora e só pode ser usado uma vez.\n\n${link}\n\nSe você não pediu a troca, ignore este email: a senha atual continua valendo.`,
      );
    } catch (e) {
      console.error(e);
      return erro(500, "Não foi possível enviar o email. Tente de novo em alguns minutos.");
    }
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
