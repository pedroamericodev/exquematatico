import { enviarRedefinicao } from "@/lib/admin";
import { enderecoDaApp, FalhaNoEnvio } from "@/lib/email";
import { erro, lerId, rota } from "@/lib/rota";

export const POST = rota<{ id: string }>(
  async (req, { id }, usuario) => {
    try {
      await enviarRedefinicao(usuario, lerId(id), enderecoDaApp(req.nextUrl.origin));
    } catch (e) {
      if (!(e instanceof FalhaNoEnvio)) throw e;
      console.error(e);
      return erro(502, "Não foi possível enviar o email. Tente de novo em alguns minutos.");
    }
    return new Response(null, { status: 204 });
  },
  { owner: true },
);

export {
  metodoNaoPermitido as GET,
  metodoNaoPermitido as PUT,
  metodoNaoPermitido as PATCH,
  metodoNaoPermitido as DELETE,
} from "@/lib/rota";
