import type { NextRequest } from "next/server";
import { definirPlano, excluirUsuario } from "@/lib/admin";
import { lerCorpo, lerId, rota } from "@/lib/rota";

type Params = { id: string };

const campo = async (req: NextRequest, nome: string) =>
  ((await lerCorpo(req)) as Record<string, unknown> | null)?.[nome];

export const PATCH = rota<Params>(
  async (req, { id }, usuario) => {
    await definirPlano(usuario, lerId(id), await campo(req, "plano"));
    return new Response(null, { status: 204 });
  },
  { owner: true },
);

export const DELETE = rota<Params>(
  async (req, { id }, usuario) => {
    const email = await campo(req, "email");
    await excluirUsuario(usuario, lerId(id), typeof email === "string" ? email : "");
    return new Response(null, { status: 204 });
  },
  { owner: true },
);

export { metodoNaoPermitido as GET, metodoNaoPermitido as POST, metodoNaoPermitido as PUT } from "@/lib/rota";
