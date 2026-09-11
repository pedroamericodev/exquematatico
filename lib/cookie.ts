import { NextResponse } from "next/server";
import { COOKIE_SESSAO, criarSessao, DURACAO_SESSAO_S } from "./sessao";

/** Resposta sem corpo que já abre a sessão do usuário. */
export function comSessao(usuarioId: number, status = 204) {
  const resposta = new NextResponse(null, { status });
  resposta.cookies.set(COOKIE_SESSAO, criarSessao(usuarioId), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: DURACAO_SESSAO_S,
  });
  return resposta;
}
