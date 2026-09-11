import { atualizarVariacao, excluirVariacao } from "@/lib/esquemas";
import { lerCorpo, lerId, rota } from "@/lib/rota";
import { VariacaoIn, validarForma } from "@/lib/validacao";

type Params = { id: string; variacaoId: string };

export const PUT = rota<Params>(
  async (req, { id, variacaoId }, usuario) => {
    const [esquemaId, varId] = [lerId(id), lerId(variacaoId)];
    const payload = validarForma(VariacaoIn, await lerCorpo(req));
    return Response.json(await atualizarVariacao(usuario.id, esquemaId, varId, payload));
  },
  { premium: true },
);

export const DELETE = rota<Params>(
  async (_req, { id, variacaoId }, usuario) => {
    await excluirVariacao(usuario.id, lerId(id), lerId(variacaoId));
    return new Response(null, { status: 204 });
  },
  { premium: true },
);

export {
  metodoNaoPermitido as GET,
  metodoNaoPermitido as POST,
  metodoNaoPermitido as PATCH,
} from "@/lib/rota";
