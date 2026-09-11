import { criarEsquema, listarEsquemas } from "@/lib/esquemas";
import { lerCorpo, rota } from "@/lib/rota";
import { EsquemaIn, ListaQuery, validarForma } from "@/lib/validacao";

export const GET = rota(async (req, _params, usuario) => {
  const { tipo } = validarForma(ListaQuery, {
    tipo: req.nextUrl.searchParams.get("tipo") ?? undefined,
  });
  return Response.json(await listarEsquemas(usuario.id, tipo ?? null));
});

export const POST = rota(
  async (req, _params, usuario) => {
    const payload = validarForma(EsquemaIn, await lerCorpo(req));
    return Response.json(await criarEsquema(usuario.id, payload), { status: 201 });
  },
  { premium: true },
);

export {
  metodoNaoPermitido as PUT,
  metodoNaoPermitido as DELETE,
  metodoNaoPermitido as PATCH,
} from "@/lib/rota";
