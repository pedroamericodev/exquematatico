import type { NextRequest } from "next/server";
import { comSessao } from "@/lib/cookie";
import { ErroValidacao } from "@/lib/regras";
import { erro, lerCorpo } from "@/lib/rota";
import { bloqueado, MENSAGEM_BLOQUEIO, registrarFalha } from "@/lib/tentativas";
import { cadastrar, ConviteInvalido, EmailEmUso } from "@/lib/usuarios";

export async function POST(req: NextRequest) {
  // Sem limite, o convite de 10 caracteres poderia ser adivinhado por força bruta.
  if (bloqueado(req, "cadastro")) return erro(429, MENSAGEM_BLOQUEIO);

  const corpo = (await lerCorpo(req)) as Record<string, unknown> | null;
  const texto = (campo: string) => (typeof corpo?.[campo] === "string" ? (corpo[campo] as string) : "");
  try {
    const usuario = await cadastrar(texto("convite"), texto("email"), texto("senha"));
    return comSessao(usuario.id, 201);
  } catch (e) {
    if (e instanceof EmailEmUso) return erro(409, e.message);
    if (e instanceof ErroValidacao) {
      if (e instanceof ConviteInvalido) registrarFalha(req, "cadastro");
      return erro(400, e.message);
    }
    throw e;
  }
}
