// Cookie de sessão assinado com HMAC, carregando o id do usuário. Sem tabela de sessão:
// invalidar todas as sessões é trocar SESSION_SECRET. O plano não vai no cookie, é lido do
// banco a cada requisição, para a mudança de plano valer na hora.
import { createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scryptAsync = promisify(scrypt) as (senha: string, sal: Buffer, tamanho: number) => Promise<Buffer>;

export const COOKIE_SESSAO = "sessao";
export const DURACAO_SESSAO_S = 30 * 24 * 60 * 60;
const TAMANHO_HASH = 64;

function segredo(): string {
  const valor = process.env.SESSION_SECRET;
  if (!valor || valor.length < 32) throw new Error("SESSION_SECRET ausente ou com menos de 32 caracteres.");
  return valor;
}

const assinar = (usuarioId: number, exp: number) =>
  createHmac("sha256", segredo()).update(`sessao:${usuarioId}:${exp}`).digest("hex");

function iguais(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

export function criarSessao(usuarioId: number): string {
  const exp = Math.floor(Date.now() / 1000) + DURACAO_SESSAO_S;
  return `${usuarioId}.${exp}.${assinar(usuarioId, exp)}`;
}

/** Id do usuário da sessão, ou null se o token é inválido ou expirou. */
export function lerSessao(token: string | undefined): number | null {
  const [uid, exp, assinatura] = token?.split(".") ?? [];
  if (!/^\d+$/.test(uid ?? "") || !/^\d+$/.test(exp ?? "") || !assinatura) return null;
  const valida = iguais(assinatura, assinar(Number(uid), Number(exp))) && Number(exp) > Date.now() / 1000;
  return valida ? Number(uid) : null;
}

/** Formato "sal:hash", ambos em hex. */
export async function gerarHashSenha(senha: string): Promise<string> {
  const sal = randomBytes(16);
  const hash = await scryptAsync(senha, sal, TAMANHO_HASH);
  return `${sal.toString("hex")}:${hash.toString("hex")}`;
}

// Hash de uma senha qualquer: login com email inexistente gasta o mesmo scrypt, e o tempo de
// resposta não revela se a conta existe.
const HASH_FICTICIO = `${"0".repeat(32)}:${"0".repeat(TAMANHO_HASH * 2)}`;

export async function senhaConfere(senha: string, hashGuardado: string | null): Promise<boolean> {
  const [sal, hash] = (hashGuardado ?? HASH_FICTICIO).split(":");
  const calculado = await scryptAsync(senha, Buffer.from(sal, "hex"), TAMANHO_HASH);
  const esperado = Buffer.from(hash ?? "", "hex");
  return hashGuardado !== null && esperado.length === calculado.length && timingSafeEqual(calculado, esperado);
}
