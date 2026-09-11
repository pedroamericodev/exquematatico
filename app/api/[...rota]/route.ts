// Sem isto o Next responde HTML para /api/qualquer-coisa; o contrato exige JSON.
export {
  rotaNaoEncontrada as GET,
  rotaNaoEncontrada as POST,
  rotaNaoEncontrada as PUT,
  rotaNaoEncontrada as DELETE,
  rotaNaoEncontrada as PATCH,
} from "@/lib/rota";
