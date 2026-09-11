// Limite de falhas por IP para login e cadastro. Em memória: a app roda numa instância só, e
// reiniciar o processo zera a contagem.
import type { NextRequest } from "next/server";

const MAX_FALHAS = 5;
const JANELA_MS = 15 * 60 * 1000;
const falhas = new Map<string, { quantidade: number; desde: number }>();

// Atrás do Caddy, o IP real chega no X-Forwarded-For; só o proxy alcança a porta da app.
const chave = (req: NextRequest, acao: string) =>
  acao + ":" + (req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local");

export function bloqueado(req: NextRequest, acao: string): boolean {
  const k = chave(req, acao);
  const registro = falhas.get(k);
  if (registro && Date.now() - registro.desde > JANELA_MS) falhas.delete(k);
  return (falhas.get(k)?.quantidade ?? 0) >= MAX_FALHAS;
}

export function registrarFalha(req: NextRequest, acao: string) {
  const k = chave(req, acao);
  const atual = falhas.get(k) ?? { quantidade: 0, desde: Date.now() };
  falhas.set(k, { ...atual, quantidade: atual.quantidade + 1 });
}

export const limparFalhas = (req: NextRequest, acao: string) => falhas.delete(chave(req, acao));

export const MENSAGEM_BLOQUEIO = "Muitas tentativas. Tente de novo em alguns minutos.";
