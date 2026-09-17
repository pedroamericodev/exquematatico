// Infra comum dos Route Handlers: sessão, plano, id da URL e erro sempre como {"erro": "..."}.
import type { NextRequest } from "next/server";
import { ErroValidacao, NaoEncontrado } from "./esquemas";
import { COOKIE_SESSAO } from "./sessao";
import { usuarioDaSessao, type Usuario } from "./usuarios";

class RotaNaoEncontrada extends Error {}

export const erro = (status: number, mensagem: string) =>
  Response.json({ erro: mensagem }, { status });

export const rotaNaoEncontrada = () => erro(404, "Rota não encontrada.");
export const metodoNaoPermitido = () => erro(405, "Método não permitido nesta rota.");
export const MENSAGEM_SO_PREMIUM = "Na conta free nada fica salvo. Salvar planos é da conta premium.";
export const MENSAGEM_SO_OWNER = "Área restrita ao owner.";

/** Equivale ao conversor <int:id> do Flask: fora de \d+, a rota não existe. */
export function lerId(valor: string): number {
  if (!/^\d+$/.test(valor)) throw new RotaNaoEncontrada();
  return Number(valor);
}

/** Corpo ausente ou JSON inválido vira null, que a validação recusa como "esperado um objeto". */
export async function lerCorpo(req: NextRequest): Promise<unknown> {
  return req.json().catch(() => null);
}

type Handler<P> = (req: NextRequest, params: P, usuario: Usuario) => Promise<Response>;

/** `premium`: a rota grava no banco, e a conta free não grava nada. `owner`: painel admin. */
export function rota<P = object>(handler: Handler<P>, opcoes: { premium?: boolean; owner?: boolean } = {}) {
  return async (req: NextRequest, ctx: { params: Promise<P> }) => {
    try {
      const usuario = await usuarioDaSessao(req.cookies.get(COOKIE_SESSAO)?.value);
      if (!usuario) return erro(401, "Sessão expirada. Entre novamente.");
      if (opcoes.premium && usuario.plano !== "premium") return erro(403, MENSAGEM_SO_PREMIUM);
      if (opcoes.owner && usuario.papel !== "owner") return erro(403, MENSAGEM_SO_OWNER);
      return await handler(req, await ctx.params, usuario);
    } catch (e) {
      if (e instanceof ErroValidacao) return erro(400, e.message);
      if (e instanceof NaoEncontrado) return erro(404, e.message);
      if (e instanceof RotaNaoEncontrada) return rotaNaoEncontrada();
      console.error(e);
      return erro(500, "Erro HTTP 500.");
    }
  };
}
