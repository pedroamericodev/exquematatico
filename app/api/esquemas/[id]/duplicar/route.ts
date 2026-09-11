import { duplicarEsquema } from "@/lib/esquemas";
import { lerId, rota } from "@/lib/rota";

export const POST = rota<{ id: string }>(
  async (_req, { id }, usuario) => Response.json(await duplicarEsquema(usuario.id, lerId(id)), { status: 201 }),
  { premium: true },
);

export {
  metodoNaoPermitido as GET,
  metodoNaoPermitido as PUT,
  metodoNaoPermitido as DELETE,
  metodoNaoPermitido as PATCH,
} from "@/lib/rota";
