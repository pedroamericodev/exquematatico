// Operações do painel admin, só para o owner. Toda ação que muda algo entra na auditoria na mesma
// transação: não existe mudança sem registro, nem registro de mudança que não aconteceu.
import { and, count, desc, eq, isNull } from "drizzle-orm";
import { db, type Transacao } from "./db";
import { auditoria, convite, esquema, usuario } from "./db/schema";
import { PLANOS } from "./dominio";
import { ErroValidacao, isoUtc, NaoEncontrado } from "./regras";
import { criarConvite, mandarLinkDeRedefinicao, normalizarEmail, type Usuario } from "./usuarios";

const MAX_CONVITES_POR_VEZ = 20;
const LIMITE_AUDITORIA = 200;

const registrar = (executor: Pick<Transacao, "insert">, ator: Usuario, acao: string, alvo: string) =>
  executor.insert(auditoria).values({ ator: ator.email, acao, alvo });

const contaInexistente = (usuarioId: number) => new NaoEncontrado(`Conta ${usuarioId} não encontrada.`);

export async function listarUsuarios() {
  const linhas = await db
    .select({
      id: usuario.id,
      email: usuario.email,
      plano: usuario.plano,
      papel: usuario.papel,
      criado_em: usuario.criado_em,
      planos: count(esquema.id),
    })
    .from(usuario)
    .leftJoin(esquema, eq(esquema.usuario_id, usuario.id))
    .groupBy(usuario.id)
    .orderBy(desc(usuario.criado_em), desc(usuario.id));
  return linhas.map((l) => ({ ...l, criado_em: isoUtc(l.criado_em) }));
}

export async function definirPlano(ator: Usuario, usuarioId: number, plano: unknown) {
  const valido = PLANOS.find((p) => p === plano);
  if (!valido) throw new ErroValidacao(`O plano deve ser ${PLANOS.map((p) => `'${p}'`).join(" ou ")}.`);
  await db.transaction(async (tx) => {
    const [alvo] = await tx
      .update(usuario)
      .set({ plano: valido })
      .where(eq(usuario.id, usuarioId))
      .returning({ email: usuario.email });
    if (!alvo) throw contaInexistente(usuarioId);
    await registrar(tx, ator, `plano: ${valido}`, alvo.email);
  });
}

/** Exclui a conta e, em cascata, os planos dela. `confirmacao` é o email da conta, digitado. */
export async function excluirUsuario(ator: Usuario, usuarioId: number, confirmacao: string) {
  await db.transaction(async (tx) => {
    const alvo = await tx.query.usuario.findFirst({
      where: eq(usuario.id, usuarioId),
      columns: { email: true, papel: true },
    });
    if (!alvo) throw contaInexistente(usuarioId);
    if (alvo.papel === "owner") throw new ErroValidacao("Conta de owner não pode ser excluída pelo painel.");
    if (normalizarEmail(confirmacao) !== alvo.email) {
      throw new ErroValidacao("Digite o email da conta para confirmar a exclusão.");
    }
    await tx.delete(usuario).where(eq(usuario.id, usuarioId));
    await registrar(tx, ator, "conta excluída", alvo.email);
  });
}

/** Manda o link de redefinição para a conta. O owner não vê nem escolhe a senha de ninguém. */
export async function enviarRedefinicao(ator: Usuario, usuarioId: number, enderecoDaApp: string) {
  const alvo = await db.query.usuario.findFirst({ where: eq(usuario.id, usuarioId), columns: { email: true } });
  if (!alvo) throw contaInexistente(usuarioId);
  await mandarLinkDeRedefinicao(alvo.email, enderecoDaApp);
  // Depois do envio: o registro diz que o email saiu, não que alguém tentou.
  await registrar(db, ator, "link de redefinição enviado", alvo.email);
}

export async function listarConvites() {
  const linhas = await db
    .select({ codigo: convite.codigo, criado_em: convite.criado_em, usado_em: convite.usado_em, email: usuario.email })
    .from(convite)
    .leftJoin(usuario, eq(usuario.id, convite.usuario_id))
    .orderBy(desc(convite.criado_em), convite.codigo);
  return linhas.map((l) => ({
    ...l,
    criado_em: isoUtc(l.criado_em),
    usado_em: l.usado_em ? isoUtc(l.usado_em) : null,
  }));
}

export async function gerarConvites(ator: Usuario, quantidade: unknown): Promise<string[]> {
  if (typeof quantidade !== "number" || !Number.isInteger(quantidade) || quantidade < 1 || quantidade > MAX_CONVITES_POR_VEZ) {
    throw new ErroValidacao(`Gere de 1 a ${MAX_CONVITES_POR_VEZ} convites por vez.`);
  }
  return db.transaction(async (tx) => {
    const codigos: string[] = [];
    for (let i = 0; i < quantidade; i++) codigos.push(await criarConvite(tx));
    await registrar(tx, ator, quantidade === 1 ? "convite gerado" : `${quantidade} convites gerados`, codigos.join(", "));
    return codigos;
  });
}

/** Apaga convite ainda não usado. O usado fica: é o histórico de quem entrou por ele. */
export async function revogarConvite(ator: Usuario, codigo: string) {
  await db.transaction(async (tx) => {
    const [apagado] = await tx
      .delete(convite)
      .where(and(eq(convite.codigo, codigo), isNull(convite.usado_em)))
      .returning({ codigo: convite.codigo });
    if (!apagado) throw new NaoEncontrado("Convite não encontrado ou já usado.");
    await registrar(tx, ator, "convite revogado", apagado.codigo);
  });
}

export async function listarAuditoria() {
  const linhas = await db
    .select()
    .from(auditoria)
    .orderBy(desc(auditoria.criado_em), desc(auditoria.id))
    .limit(LIMITE_AUDITORIA);
  return linhas.map((l) => ({ ...l, criado_em: isoUtc(l.criado_em) }));
}

export type ContaAdmin = Awaited<ReturnType<typeof listarUsuarios>>[number];
export type ConviteAdmin = Awaited<ReturnType<typeof listarConvites>>[number];
export type RegistroAuditoria = Awaited<ReturnType<typeof listarAuditoria>>[number];
