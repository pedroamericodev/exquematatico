export async function register() {
  // No build não há banco disponível (imagem Docker); as migrations rodam ao subir o servidor.
  // Sem DATABASE_URL o app roda sem banco (modo local do quadro) e não há o que migrar.
  // O import condicional mantém as APIs de Node fora do bundle Edge do instrumentation.
  if (
    process.env.NEXT_RUNTIME === "nodejs" &&
    process.env.NEXT_PHASE !== "phase-production-build" &&
    process.env.DATABASE_URL
  ) {
    const { migrar } = await import("./lib/db/migrar");
    await migrar();
  }
}
