import { atualizarEsquema, excluirEsquema, obterEsquema } from "@/lib/esquemas";
import { lerCorpo, lerId, rota } from "@/lib/rota";
import { EsquemaIn, validarForma } from "@/lib/validacao";

type Params = { id: string };

export const GET = rota<Params>(async (_req, { id }, usuario) =>
  Response.json(await obterEsquema(usuario.id, lerId(id))),
);

export const PUT = rota<Params>(
  async (req, { id }, usuario) => {
    const esquemaId = lerId(id);
    const payload = validarForma(EsquemaIn, await lerCorpo(req));
    return Response.json(await atualizarEsquema(usuario.id, esquemaId, payload));
  },
  { premium: true },
);

export const DELETE = rota<Params>(
  async (_req, { id }, usuario) => {
    await excluirEsquema(usuario.id, lerId(id));
    return new Response(null, { status: 204 });
  },
  { premium: true },
);

export { metodoNaoPermitido as POST, metodoNaoPermitido as PATCH } from "@/lib/rota";
