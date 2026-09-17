import { revogarConvite } from "@/lib/admin";
import { rota } from "@/lib/rota";

export const DELETE = rota<{ codigo: string }>(
  async (_req, { codigo }, usuario) => {
    await revogarConvite(usuario, codigo);
    return new Response(null, { status: 204 });
  },
  { owner: true },
);

export {
  metodoNaoPermitido as GET,
  metodoNaoPermitido as POST,
  metodoNaoPermitido as PUT,
  metodoNaoPermitido as PATCH,
} from "@/lib/rota";
