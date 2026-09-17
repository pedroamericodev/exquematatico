// Contas: login, cadastro por convite e leitura do usuário da sessão.
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db, type Transacao } from "./db";
import { convite, esquema, redefinicao, usuario } from "./db/schema";
import { enviarEmail } from "./email";
import { ErroValidacao } from "./regras";
import { gerarHashSenha, lerSessao, senhaConfere } from "./sessao";

export type Plano = (typeof usuario.$inferSelect)["plano"];
export type Papel = (typeof usuario.$inferSelect)["papel"];
export type Usuario = { id: number; email: string; plano: Plano; papel: Papel };

export class EmailEmUso extends Error {}
export class ConviteInvalido extends ErroValidacao {}

const SENHA_MIN = 8;
const SENHA_MAX = 200;
const COLUNAS = { id: true, email: true, plano: true, papel: true } as const;

export const normalizarEmail = (email: string) => email.trim().toLowerCase();

export async function usuarioDaSessao(token: string | undefined): Promise<Usuario | null> {
  const id = lerSessao(token);
  if (id === null) return null;
  // Conta apagada depois do login invalida a sessão.
  return (await db.query.usuario.findFirst({ where: eq(usuario.id, id), columns: COLUNAS })) ?? null;
}

export async function autenticar(email: string, senha: string): Promise<Usuario | null> {
  const linha = await db.query.usuario.findFirst({ where: eq(usuario.email, normalizarEmail(email)) });
  if (!(await senhaConfere(senha, linha?.senha_hash ?? null)) || !linha) return null;
  return { id: linha.id, email: linha.email, plano: linha.plano, papel: linha.papel };
}

function validarCredenciais(email: string, senha: string): string {
  const normalizado = normalizarEmail(email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizado) || normalizado.length > 254) {
    throw new ErroValidacao("Email inválido.");
  }
  if (senha.length < SENHA_MIN || senha.length > SENHA_MAX) {
    throw new ErroValidacao(`A senha deve ter entre ${SENHA_MIN} e ${SENHA_MAX} caracteres.`);
  }
  return normalizado;
}

async function inserirUsuario(tx: Transacao, email: string, senha: string, plano: Plano) {
  const [criado] = await tx
    .insert(usuario)
    .values({ email, senha_hash: await gerarHashSenha(senha), plano })
    .onConflictDoNothing({ target: usuario.email })
    .returning({ id: usuario.id, email: usuario.email, plano: usuario.plano, papel: usuario.papel });
  if (!criado) throw new EmailEmUso("Já existe uma conta com este email.");
  return criado;
}

/** Cria a conta free consumindo o convite. Convite usado ou inexistente é recusado. */
export async function cadastrar(codigo: string, email: string, senha: string): Promise<Usuario> {
  const normalizado = validarCredenciais(email, senha);
  return db.transaction(async (tx) => {
    // O UPDATE condicional reserva o convite; duas contas não nascem do mesmo código.
    const [reservado] = await tx
      .update(convite)
      .set({ usado_em: new Date() })
      .where(and(eq(convite.codigo, codigo.trim().toUpperCase()), isNull(convite.usado_em)))
      .returning({ codigo: convite.codigo });
    if (!reservado) throw new ConviteInvalido("Convite inválido ou já usado.");
    const criado = await inserirUsuario(tx, normalizado, senha, "free");
    await tx.update(convite).set({ usuario_id: criado.id }).where(eq(convite.codigo, reservado.codigo));
    return criado;
  });
}

export class SenhaIncorreta extends Error {}

/** Troca a senha da própria conta, conferindo a atual. A sessão continua valendo. */
export async function trocarSenha(usuarioId: number, atual: string, nova: string): Promise<void> {
  const linha = await db.query.usuario.findFirst({ where: eq(usuario.id, usuarioId) });
  if (!linha || !(await senhaConfere(atual, linha?.senha_hash ?? null))) {
    throw new SenhaIncorreta("Senha atual incorreta.");
  }
  validarCredenciais(linha.email, nova);
  if (nova === atual) throw new ErroValidacao("A senha nova é igual à atual.");
  await db.update(usuario).set({ senha_hash: await gerarHashSenha(nova) }).where(eq(usuario.id, usuarioId));
}

export class TokenInvalido extends ErroValidacao {}

const VALIDADE_REDEFINICAO_MS = 60 * 60 * 1000;
// Token de 256 bits sorteado: hash sem sal já é caro demais de inverter, e o SHA-256 mantém a
// comparação numa busca por chave primária.
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/**
 * Abre uma redefinição para o email e devolve o token do link, ou null se a conta não existe —
 * quem chama responde igual nos dois casos, para não revelar quem tem conta. Pedir de novo
 * invalida o link anterior.
 */
export async function criarRedefinicao(email: string): Promise<{ usuario: Usuario; token: string } | null> {
  const dono = await db.query.usuario.findFirst({
    where: eq(usuario.email, normalizarEmail(email)),
    columns: COLUNAS,
  });
  if (!dono) return null;
  const token = randomBytes(32).toString("base64url");
  await db.transaction(async (tx) => {
    await tx.delete(redefinicao).where(eq(redefinicao.usuario_id, dono.id));
    await tx.insert(redefinicao).values({
      token_hash: hashToken(token),
      usuario_id: dono.id,
      expira_em: new Date(Date.now() + VALIDADE_REDEFINICAO_MS),
    });
  });
  return { usuario: dono, token };
}

/** Cria a redefinição e manda o link por email. False se não há conta com o email. */
export async function mandarLinkDeRedefinicao(email: string, enderecoDaApp: string): Promise<boolean> {
  const pedido = await criarRedefinicao(email);
  if (!pedido) return false;
  const link = `${enderecoDaApp}/redefinir?token=${pedido.token}`;
  await enviarEmail(
    pedido.usuario.email,
    "Redefinir a senha do ExquemaTatico",
    `Para escolher uma senha nova, abra o link abaixo. Ele vale por 1 hora e só pode ser usado uma vez.\n\n${link}\n\nSe você não pediu a troca, ignore este email: a senha atual continua valendo.`,
  );
  return true;
}

/** Troca a senha pelo token do email, de uso único. Senha recusada mantém o link valendo. */
export async function redefinirSenha(token: string, nova: string): Promise<void> {
  return db.transaction(async (tx) => {
    // O DELETE condicional consome o token: dois pedidos com o mesmo link, só um passa.
    const [consumido] = await tx
      .delete(redefinicao)
      .where(and(eq(redefinicao.token_hash, hashToken(token)), gt(redefinicao.expira_em, new Date())))
      .returning({ usuario_id: redefinicao.usuario_id });
    if (!consumido) throw new TokenInvalido("Link inválido ou expirado. Peça outro.");
    const dono = (await tx.query.usuario.findFirst({ where: eq(usuario.id, consumido.usuario_id) }))!;
    validarCredenciais(dono.email, nova);
    await tx
      .update(usuario)
      .set({ senha_hash: await gerarHashSenha(nova) })
      .where(eq(usuario.id, dono.id));
  });
}

// Sem 0/O e 1/I: o código é digitado a partir de uma mensagem.
const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** `executor`: a transação de quem chama, para o convite e o registro dele entrarem juntos. */
export async function criarConvite(executor: Pick<Transacao, "insert"> = db): Promise<string> {
  const codigo = Array.from(randomBytes(10), (b) => ALFABETO[b % ALFABETO.length]).join("");
  await executor.insert(convite).values({ codigo });
  return codigo;
}

// Dono provisório criado pela migration para os esquemas anteriores às contas; não faz login.
const EMAIL_LEGADO = "legado@exquematatico.local";

/**
 * Cria uma conta pela linha de comando (a premium não passa por convite). Se existir o dono
 * provisório da migration, os esquemas dele passam para a conta nova.
 */
export async function criarUsuario(email: string, senha: string, plano: Plano) {
  const normalizado = validarCredenciais(email, senha);
  return db.transaction(async (tx) => {
    const criado = await inserirUsuario(tx, normalizado, senha, plano);
    const legado = await tx.query.usuario.findFirst({ where: eq(usuario.email, EMAIL_LEGADO) });
    let adotados = 0;
    if (legado) {
      adotados = (
        await tx.update(esquema).set({ usuario_id: criado.id }).where(eq(esquema.usuario_id, legado.id)).returning({ id: esquema.id })
      ).length;
      await tx.delete(usuario).where(eq(usuario.id, legado.id));
    }
    return { usuario: criado, adotados };
  });
}
