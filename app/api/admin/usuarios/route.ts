import { listarUsuarios } from "@/lib/admin";
import { rota } from "@/lib/rota";

export const GET = rota(async () => Response.json(await listarUsuarios()), { owner: true });

export {
  metodoNaoPermitido as POST,
  metodoNaoPermitido as PUT,
  metodoNaoPermitido as PATCH,
  metodoNaoPermitido as DELETE,
} from "@/lib/rota";
