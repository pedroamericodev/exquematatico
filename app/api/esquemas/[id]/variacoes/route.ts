import { criarVariacao } from "@/lib/esquemas";
import { lerCorpo, lerId, rota } from "@/lib/rota";
import { VariacaoIn, validarForma } from "@/lib/validacao";

export const POST = rota<{ id: string }>(
  async (req, { id }, usuario) => {
    const esquemaId = lerId(id);
    const payload = validarForma(VariacaoIn, await lerCorpo(req));
    return Response.json(await criarVariacao(usuario.id, esquemaId, payload), { status: 201 });
  },
  { premium: true },
);

export {
  metodoNaoPermitido as GET,
  metodoNaoPermitido as PUT,
  metodoNaoPermitido as DELETE,
  metodoNaoPermitido as PATCH,
} from "@/lib/rota";
