import { NextResponse } from "next/server";
import { COOKIE_SESSAO } from "@/lib/sessao";

export async function POST() {
  const resposta = new NextResponse(null, { status: 204 });
  resposta.cookies.delete(COOKIE_SESSAO);
  return resposta;
}
