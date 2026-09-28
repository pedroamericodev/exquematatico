// Transmissão ao vivo do quadro: o dono publica a cena (a variação que está na tela) e visitantes
// sem conta assistem por SSE, cada um com o seu cursor. Há dois links: o de assistir só dá
// leitura; o de editar também manda alterações da cena, que o servidor repassa ao navegador do
// dono. Só o dono aplica e grava: o visitante nunca escreve no banco. Tudo em memória, como o limite de tentativas: a app roda numa instância só, e
// reiniciar o servidor encerra as transmissões.
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { NaoEncontrado } from "./regras";
import type { Enviar } from "./sse";
import { VariacaoIn } from "./validacao";

// Só o que aparece no campo. O parse descarta o resto (ids, chave, anotações do plano).
export const CenaIn = z
  .object({
    plano: z.string().max(80),
    // A variação da etapa na tela: as outras etapas não saem do navegador do dono.
    // `situacao` só existe na criação da variação; não é conteúdo do campo.
    variacao: VariacaoIn.omit({ chave: true, etapas: true, situacao: true }),
    // Reprodução da jogada em curso: o campo de quem assiste anima entre as etapas também.
    animando: z.boolean().default(false),
    // Muda quando o dono troca de variação, de etapa ou toca a jogada: edição feita sobre outro
    // quadro é descartada em vez de sobrescrever este.
    quadro: z.int().min(0).default(0),
  })
  .nullable();
export type Cena = z.infer<typeof CenaIn>;

export const EdicaoIn = z.object({
  id: z.string().max(64),
  chave: z.string().max(64),
  quadro: z.int().min(0),
  variacao: VariacaoIn.pick({ casa: true, visitante: true, bola: true, desenhos: true, zonas: true, anotacoes: true }),
});
export type Edicao = { quadro: number; variacao: z.infer<typeof EdicaoIn>["variacao"] };

const coordenada = z.number().min(0).max(100).nullable();
export const CursorIn = z.object({
  id: z.string().max(64),
  chave: z.string().max(64),
  x: coordenada,
  y: coordenada,
});

export type Pessoa = { id: string; nome: string; cor: string; dono: boolean };
export type Cursor = { id: string; x: number | null; y: number | null };

type Participante = Pessoa & { editor: boolean; chave: string; enviar: Enviar; fechar: () => void; cursor: Cursor; movidoEm: number };
type Sessao = {
  token: string;
  tokenEdicao: string;
  donoId: number;
  cena: Cena;
  participantes: Map<string, Participante>;
  visitantes: number;
  cursoresMudaram: boolean;
  tique: ReturnType<typeof setInterval>;
  fim?: ReturnType<typeof setTimeout>;
};

export const MAX_VISITANTES = 25;
export const MENSAGEM_ENCERRADA = "Transmissão encerrada.";
// Dono que recarrega a página ou perde a rede por instantes não derruba quem assiste.
const TOLERANCIA_DONO_MS = 15_000;
// Cursores saem em lote, no máximo 20 vezes por segundo, qualquer que seja o número de pessoas.
const INTERVALO_CURSORES_MS = 50;
const MIN_ENTRE_CURSORES_MS = 25;
const CORES = ["#f472b6", "#a78bfa", "#34d399", "#fb923c", "#60a5fa", "#facc15"];

// No globalThis: o hot reload do dev e os bundles de cada rota não podem ter mapas separados.
const cache = globalThis as unknown as { transmissoes?: { porToken: Map<string, Sessao>; porDono: Map<number, Sessao> } };
const hub = (cache.transmissoes ??= { porToken: new Map(), porDono: new Map() });

const sorteio = (bytes: number) => randomBytes(bytes).toString("base64url");

function transmitir(sessao: Sessao, evento: string, dados: unknown, filtro: (p: Participante) => boolean = () => true) {
  for (const p of sessao.participantes.values()) if (filtro(p)) p.enviar(evento, dados);
}

const pessoas = (sessao: Sessao): Pessoa[] =>
  [...sessao.participantes.values()].map(({ id, nome, cor, dono }) => ({ id, nome, cor, dono }));

const cursores = (sessao: Sessao): Cursor[] => [...sessao.participantes.values()].map((p) => p.cursor);

function encerrar(sessao: Sessao) {
  clearInterval(sessao.tique);
  clearTimeout(sessao.fim);
  hub.porToken.delete(sessao.token);
  hub.porToken.delete(sessao.tokenEdicao);
  if (hub.porDono.get(sessao.donoId) === sessao) hub.porDono.delete(sessao.donoId);
  for (const p of [...sessao.participantes.values()]) {
    p.enviar("encerrada", null);
    p.fechar();
  }
}

function agendarFim(sessao: Sessao) {
  clearTimeout(sessao.fim);
  sessao.fim = setTimeout(() => encerrar(sessao), TOLERANCIA_DONO_MS);
}

/** Abre a transmissão do dono e devolve os tokens dos dois links. Uma por dono: a anterior acaba. */
export function iniciar(donoId: number): { token: string; edicao: string } {
  const anterior = hub.porDono.get(donoId);
  if (anterior) encerrar(anterior);
  const sessao: Sessao = {
    token: sorteio(24),
    tokenEdicao: sorteio(24),
    donoId,
    cena: null,
    participantes: new Map(),
    visitantes: 0,
    cursoresMudaram: false,
    tique: setInterval(() => {
      if (!sessao.cursoresMudaram) return;
      sessao.cursoresMudaram = false;
      transmitir(sessao, "cursores", cursores(sessao));
    }, INTERVALO_CURSORES_MS),
  };
  hub.porToken.set(sessao.token, sessao);
  hub.porToken.set(sessao.tokenEdicao, sessao);
  hub.porDono.set(donoId, sessao);
  // Se o dono nunca conectar o canal dele, a sessão não fica aberta para sempre.
  agendarFim(sessao);
  return { token: sessao.token, edicao: sessao.tokenEdicao };
}

export function encerrarDoDono(donoId: number) {
  const sessao = hub.porDono.get(donoId);
  if (sessao) encerrar(sessao);
}

export function publicar(donoId: number, cena: Cena) {
  const sessao = hub.porDono.get(donoId);
  if (!sessao) throw new NaoEncontrado(MENSAGEM_ENCERRADA);
  sessao.cena = cena;
  transmitir(sessao, "cena", cena, (p) => !p.dono);
}

export const sessaoPorToken = (token: string) => hub.porToken.get(token);
export const sessaoDoDono = (donoId: number) => hub.porDono.get(donoId);

export const lotada = (sessao: Sessao) =>
  [...sessao.participantes.values()].filter((p) => !p.dono).length >= MAX_VISITANTES;

export const linkDeEdicao = (sessao: Sessao, token: string) => token === sessao.tokenEdicao;

/** Entra na sessão e devolve a saída. O dono que reconecta substitui a conexão anterior. */
export function conectar(
  sessao: Sessao,
  dono: boolean,
  enviar: Enviar,
  fechar: () => void,
  editor = dono,
): () => void {
  if (dono) {
    clearTimeout(sessao.fim);
    sessao.participantes.get("dono")?.fechar();
  }
  const numero = dono ? 0 : ++sessao.visitantes;
  const id = dono ? "dono" : sorteio(9);
  const participante: Participante = {
    id,
    nome: dono ? "Apresentador" : `Visitante ${numero}`,
    cor: dono ? "#edefe7" : CORES[(numero - 1) % CORES.length],
    dono,
    editor,
    chave: sorteio(18),
    enviar,
    fechar,
    cursor: { id, x: null, y: null },
    movidoEm: 0,
  };
  sessao.participantes.set(id, participante);

  enviar("voce", { id, chave: participante.chave, nome: participante.nome, editor });
  if (!dono) enviar("cena", sessao.cena);
  enviar("cursores", cursores(sessao));
  transmitir(sessao, "presenca", pessoas(sessao));

  return () => {
    // Uma conexão substituída não pode tirar da sessão a que entrou no lugar dela.
    if (sessao.participantes.get(id) !== participante) return;
    sessao.participantes.delete(id);
    if (dono && hub.porToken.get(sessao.token) === sessao) agendarFim(sessao);
    sessao.cursoresMudaram = true;
    transmitir(sessao, "presenca", pessoas(sessao));
  };
}

/** Repassa ao dono a cena alterada por quem abriu o link de editar. False se a sessão, a pessoa ou a permissão não existem. */
export function editar(token: string, dados: z.infer<typeof EdicaoIn>): boolean {
  const sessao = hub.porToken.get(token);
  const participante = sessao?.participantes.get(dados.id);
  if (!sessao || !participante || participante.chave !== dados.chave || !participante.editor) return false;
  const edicao: Edicao = { quadro: dados.quadro, variacao: dados.variacao };
  sessao.participantes.get("dono")?.enviar("edicao", edicao);
  return true;
}

/** Posição do cursor em % do campo; null quando o ponteiro sai dele. False se a sessão ou a pessoa não existem. */
export function moverCursor(token: string, dados: z.infer<typeof CursorIn>): boolean {
  const participante = hub.porToken.get(token)?.participantes.get(dados.id);
  if (!participante || participante.chave !== dados.chave) return false;
  const agora = Date.now();
  if (agora - participante.movidoEm < MIN_ENTRE_CURSORES_MS) return true;
  participante.movidoEm = agora;
  participante.cursor = { id: dados.id, x: dados.x, y: dados.x === null ? null : dados.y };
  hub.porToken.get(token)!.cursoresMudaram = true;
  return true;
}
