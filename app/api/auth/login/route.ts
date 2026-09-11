import type { NextRequest } from "next/server";
import { comSessao } from "@/lib/cookie";
import { erro, lerCorpo } from "@/lib/rota";
import { bloqueado, limparFalhas, MENSAGEM_BLOQUEIO, registrarFalha } from "@/lib/tentativas";
import { autenticar } from "@/lib/usuarios";

export async function POST(req: NextRequest) {
  if (bloqueado(req, "login")) return erro(429, MENSAGEM_BLOQUEIO);

  const corpo = (await lerCorpo(req)) as { email?: unknown; senha?: unknown } | null;
  const email = typeof corpo?.email === "string" ? corpo.email : "";
  const senha = typeof corpo?.senha === "string" ? corpo.senha : "";
  const usuario = await autenticar(email, senha);
  if (!usuario) {
    registrarFalha(req, "login");
    return erro(401, "Email ou senha incorretos.");
  }
  limparFalhas(req, "login");
  return comSessao(usuario.id);
}
