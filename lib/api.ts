// Todas as chamadas fetch do front. Mesma origem: a API é servida pelo próprio Next.
import type { ContaAdmin, ConviteAdmin, RegistroAuditoria } from "./admin";
import type { Esquema } from "./esquemas";
import type { Situacao } from "./situacoes";

const API_BASE_URL = "/api";

/** 401 da API: quem chama leva o usuário ao login. */
export class SessaoExpirada extends Error {}

async function requisitar<T>(caminho: string, opcoes: RequestInit = {}): Promise<T> {
  let resposta: Response;
  try {
    resposta = await fetch(API_BASE_URL + caminho, opcoes);
  } catch {
    throw new Error("Não foi possível conectar à API.");
  }
  if (resposta.status === 401) throw new SessaoExpirada("Sessão expirada. Entre novamente.");
  if (resposta.status === 204) return null as T;
  const corpo = await resposta.json().catch(() => ({}));
  if (!resposta.ok) throw new Error(corpo.erro || "Erro " + resposta.status + " na API.");
  return corpo;
}

function comJson(metodo: string, dados: unknown): RequestInit {
  return { method: metodo, headers: { "Content-Type": "application/json" }, body: JSON.stringify(dados) };
}

type DadosEsquema = { nome: string; formacao: string; tipo: string; anotacoes: string; pro_clubs?: boolean };

export const api = {
  listarEsquemas: (tipo: string) =>
    requisitar<Esquema[]>("/esquemas" + (tipo ? "?tipo=" + encodeURIComponent(tipo) : "")),
  obterEsquema: (id: number) => requisitar<Esquema>("/esquemas/" + id),
  criarEsquema: (dados: DadosEsquema) => requisitar<Esquema>("/esquemas", comJson("POST", dados)),
  atualizarEsquema: (id: number, dados: DadosEsquema) =>
    requisitar<Esquema>("/esquemas/" + id, comJson("PUT", dados)),
  excluirEsquema: (id: number) => requisitar<null>("/esquemas/" + id, { method: "DELETE" }),
  duplicarEsquema: (id: number) => requisitar<Esquema>("/esquemas/" + id + "/duplicar", { method: "POST" }),

  criarVariacao: (esquemaId: number, dados: { nome: string; situacao?: Situacao | null }) =>
    requisitar<Esquema>("/esquemas/" + esquemaId + "/variacoes", comJson("POST", dados)),
  atualizarVariacao: (esquemaId: number, variacaoId: number, dados: unknown) =>
    requisitar<Esquema>("/esquemas/" + esquemaId + "/variacoes/" + variacaoId, comJson("PUT", dados)),
  excluirVariacao: (esquemaId: number, variacaoId: number) =>
    requisitar<null>("/esquemas/" + esquemaId + "/variacoes/" + variacaoId, { method: "DELETE" }),

  trocarSenha: (atual: string, nova: string) =>
    requisitar<null>("/auth/senha", comJson("PATCH", { atual, nova })),
  sair: () => fetch("/api/auth/logout", { method: "POST" }),
};

/** Transmissão ao vivo do quadro, só premium. O visitante não usa este módulo. */
export const apiTransmissao = {
  iniciar: () => requisitar<{ token: string; edicao: string }>("/transmissao", { method: "POST" }),
  publicar: (cena: unknown) => requisitar<null>("/transmissao", comJson("PUT", cena)),
  encerrar: () => requisitar<null>("/transmissao", { method: "DELETE" }),
};

/** Painel admin, só owner. */
export const apiAdmin = {
  usuarios: () => requisitar<ContaAdmin[]>("/admin/usuarios"),
  definirPlano: (id: number, plano: string) => requisitar<null>(`/admin/usuarios/${id}`, comJson("PATCH", { plano })),
  excluirUsuario: (id: number, email: string) => requisitar<null>(`/admin/usuarios/${id}`, comJson("DELETE", { email })),
  enviarRedefinicao: (id: number) => requisitar<null>(`/admin/usuarios/${id}/redefinicao`, { method: "POST" }),
  convites: () => requisitar<ConviteAdmin[]>("/admin/convites"),
  gerarConvites: (quantidade: number) =>
    requisitar<{ codigos: string[] }>("/admin/convites", comJson("POST", { quantidade })),
  revogarConvite: (codigo: string) =>
    requisitar<null>(`/admin/convites/${encodeURIComponent(codigo)}`, { method: "DELETE" }),
  auditoria: () => requisitar<RegistroAuditoria[]>("/admin/auditoria"),
};

/** O que o quadro usa da API; a conta free recebe uma implementação local (api-local.ts). */
export type ApiQuadro = Omit<typeof api, "sair" | "trocarSenha">;
