import { lerCorpo, rota } from "@/lib/rota";
import { CenaIn, encerrarDoDono, iniciar, publicar } from "@/lib/transmissao";
import { validarForma } from "@/lib/validacao";

export const POST = rota(async (_req, _params, usuario) => Response.json({ token: iniciar(usuario.id) }, { status: 201 }), {
  premium: true,
});

export const PUT = rota(
  async (req, _params, usuario) => {
    publicar(usuario.id, validarForma(CenaIn, await lerCorpo(req)));
    return new Response(null, { status: 204 });
  },
  { premium: true },
);

export const DELETE = rota(
  async (_req, _params, usuario) => {
    encerrarDoDono(usuario.id);
    return new Response(null, { status: 204 });
  },
  { premium: true },
);

export { metodoNaoPermitido as GET } from "@/lib/rota";
