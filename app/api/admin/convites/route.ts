import { gerarConvites, listarConvites } from "@/lib/admin";
import { lerCorpo, rota } from "@/lib/rota";

export const GET = rota(async () => Response.json(await listarConvites()), { owner: true });

export const POST = rota(
  async (req, _params, usuario) => {
    const corpo = (await lerCorpo(req)) as Record<string, unknown> | null;
    return Response.json({ codigos: await gerarConvites(usuario, corpo?.quantidade) }, { status: 201 });
  },
  { owner: true },
);

export { metodoNaoPermitido as PUT, metodoNaoPermitido as PATCH, metodoNaoPermitido as DELETE } from "@/lib/rota";
