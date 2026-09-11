import { erro, lerCorpo, rota } from "@/lib/rota";
import { bloqueado, limparFalhas, MENSAGEM_BLOQUEIO, registrarFalha } from "@/lib/tentativas";
import { SenhaIncorreta, trocarSenha } from "@/lib/usuarios";

export const PATCH = rota(async (req, _params, usuario) => {
  // Mesmo limite do login: a senha atual não vira alvo de tentativa em série.
  if (bloqueado(req, "senha")) return erro(429, MENSAGEM_BLOQUEIO);

  const corpo = (await lerCorpo(req)) as Record<string, unknown> | null;
  const texto = (campo: string) => (typeof corpo?.[campo] === "string" ? (corpo[campo] as string) : "");
  try {
    await trocarSenha(usuario.id, texto("atual"), texto("nova"));
  } catch (e) {
    if (e instanceof SenhaIncorreta) {
      registrarFalha(req, "senha");
      return erro(401, e.message);
    }
    throw e;
  }
  limparFalhas(req, "senha");
  return new Response(null, { status: 204 });
});

export {
  metodoNaoPermitido as GET,
  metodoNaoPermitido as POST,
  metodoNaoPermitido as PUT,
  metodoNaoPermitido as DELETE,
} from "@/lib/rota";
