// Porta das checagens HTTP do test_rotas.py do MVP, contra a API nova rodando de verdade.
//
// Sobe o server.js do build standalone (o mesmo da imagem Docker; exige `next build` antes)
// numa porta própria, apontado para um banco
// separado. As contas de teste são criadas direto no banco; cada teste começa sem esquemas.
//
// Fora da porta: CORS para a origem null do file:// (o front agora é da mesma origem) e o
// documento OpenAPI (Swagger fora do escopo).
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { after, before, beforeEach, describe, test } from "node:test";
import postgres from "postgres";
import type { Esquema } from "../lib/esquemas";
import { gerarHashSenha } from "../lib/sessao";

if (existsSync(".env")) process.loadEnvFile(".env");

const PORTA = 3100;
const BASE = `http://localhost:${PORTA}`;

function urlDoBancoDeTeste(): URL {
  const url = new URL(process.env.DATABASE_URL_TESTE ?? process.env.DATABASE_URL ?? "");
  if (!process.env.DATABASE_URL_TESTE) url.pathname += "_teste";
  // Os testes apagam tudo entre um caso e outro: nunca rodar contra outro banco.
  if (!url.pathname.endsWith("_teste")) throw new Error(`Banco de teste precisa terminar em _teste: ${url.pathname}`);
  return url;
}

const urlTeste = urlDoBancoDeTeste();
const SENHA = randomBytes(12).toString("hex");
const CONTAS = {
  premium: "premium@teste.local",
  outra: "outra@teste.local",
  free: "free@teste.local",
  owner: "owner@teste.local",
};
const cookies: Record<keyof typeof CONTAS, string> = { premium: "", outra: "", free: "", owner: "" };
let servidor: ChildProcess;
let sql: postgres.Sql;
let cookie = "";

// Corpo de erro ou de esquema; a listagem pede Esquema[] explicitamente.
type Corpo = Esquema & { erro: string };
type Resposta<T> = { status: number; corpo: T; texto: string; headers: Headers };

/** `sessao`: cookie da conta que faz a requisição; null envia sem sessão. */
async function req<T = Corpo>(
  metodo: string,
  caminho: string,
  corpo?: unknown,
  sessao: string | null = cookie,
): Promise<Resposta<T>> {
  const headers: Record<string, string> = {};
  if (sessao) headers.cookie = sessao;
  if (corpo !== undefined) headers["content-type"] = "application/json";
  const r = await fetch(BASE + caminho, {
    method: metodo,
    headers,
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
    redirect: "manual",
  });
  const texto = await r.text();
  let json = null;
  try {
    json = JSON.parse(texto);
  } catch {}
  return { status: r.status, corpo: json as T, texto, headers: r.headers };
}

const esquemaValido = (extra: Record<string, unknown> = {}) => ({
  nome: "Teste",
  formacao: "4-3-3",
  tipo: "ofensivo",
  ...extra,
});

async function criar(extra: Record<string, unknown> = {}): Promise<Esquema> {
  const r = await req("POST", "/api/esquemas", esquemaValido(extra));
  assert.equal(r.status, 201, r.texto);
  return r.corpo;
}

async function login(email: string, senha: string) {
  return fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, senha }),
  });
}

const cookieDe = (r: Response) => r.headers.getSetCookie()[0].split(";")[0];

async function cadastrar(dados: Record<string, string>) {
  return fetch(`${BASE}/api/auth/cadastro`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(dados),
  });
}

async function esperarServidor() {
  for (let i = 0; i < 120; i++) {
    if (servidor.exitCode !== null) throw new Error(`server.js encerrou com código ${servidor.exitCode}`);
    try {
      if ((await fetch(`${BASE}/api/esquemas`)).status === 401) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("server.js não respondeu em 60s");
}

before(async () => {
  if (!existsSync(".next/standalone/server.js")) throw new Error("Rode `npm run build` antes dos testes de rota.");

  const nomeBanco = urlTeste.pathname.slice(1);
  const principal = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  const [{ existe }] = await principal`SELECT EXISTS (SELECT 1 FROM pg_database WHERE datname = ${nomeBanco}) AS existe`;
  if (!existe) await principal.unsafe(`CREATE DATABASE "${nomeBanco}"`);
  await principal.end();

  // cwd na raiz do projeto: as migrations são lidas de ./drizzle no boot.
  servidor = spawn(process.execPath, [".next/standalone/server.js"], {
    env: {
      ...process.env,
      PORT: String(PORTA),
      HOSTNAME: "localhost",
      DATABASE_URL: urlTeste.toString(),
      SESSION_SECRET: randomBytes(32).toString("hex"),
      // Base dos links de redefinição. A chave vai vazia de propósito: o teste não manda email,
      // mesmo com a chave real no .env.
      APP_URL: BASE,
      RESEND_API_KEY: "",
    },
    stdio: ["ignore", "ignore", "inherit"],
  });
  await esperarServidor();

  sql = postgres(urlTeste.toString(), { max: 1, onnotice: () => {} });
  await sql`TRUNCATE usuario, convite, auditoria RESTART IDENTITY CASCADE`;
  const hash = await gerarHashSenha(SENHA);
  await sql`INSERT INTO usuario (email, senha_hash, plano, papel) VALUES
    (${CONTAS.premium}, ${hash}, 'premium', 'usuario'), (${CONTAS.outra}, ${hash}, 'premium', 'usuario'),
    (${CONTAS.free}, ${hash}, 'free', 'usuario'), (${CONTAS.owner}, ${hash}, 'premium', 'owner')`;
  for (const conta of Object.keys(CONTAS) as (keyof typeof CONTAS)[]) {
    const r = await login(CONTAS[conta], SENHA);
    assert.equal(r.status, 204);
    cookies[conta] = cookieDe(r);
  }
  cookie = cookies.premium;
});

after(async () => {
  servidor?.kill();
  await sql?.end();
});

beforeEach(async () => {
  await sql`TRUNCATE esquema RESTART IDENTITY CASCADE`;
});

describe("listagem", () => {
  test("lista vazia", async () => {
    const r = await req<Esquema[]>("GET", "/api/esquemas");
    assert.equal(r.status, 200);
    assert.deepEqual(r.corpo, []);
  });

  test("lista com variações aninhadas", async () => {
    await criar();
    const { corpo } = await req<Esquema[]>("GET", "/api/esquemas");
    assert.equal(corpo.length, 1);
    assert.equal(corpo[0].variacoes.length, 1);
    assert.equal(corpo[0].variacoes[0].casa.length, 11);
  });

  test("filtra por tipo", async () => {
    await criar({ nome: "A", tipo: "ofensivo" });
    await criar({ nome: "B", tipo: "defensivo" });
    const { corpo } = await req<Esquema[]>("GET", "/api/esquemas?tipo=defensivo");
    assert.deepEqual(corpo.map((e) => e.nome), ["B"]);
  });

  test("tipo inválido devolve 400 em JSON", async () => {
    const r = await req("GET", "/api/esquemas?tipo=inventado");
    assert.equal(r.status, 400);
    assert.ok("erro" in r.corpo);
  });
});

describe("criação", () => {
  test("cria com 201 e só o Padrão", async () => {
    const corpo = await criar();
    assert.deepEqual(
      corpo.variacoes.map((v) => v.chave),
      ["padrao"],
    );
  });

  test("serializa bola e camadas táticas", async () => {
    const variacao = (await criar()).variacoes[0];
    assert.deepEqual(variacao.bola, { x: 50, y: 50 });
    for (const camada of ["desenhos", "zonas", "anotacoes"] as const) {
      assert.deepEqual(variacao[camada], [], camada);
    }
  });

  test("formação inválida devolve 400", async () => {
    const r = await req("POST", "/api/esquemas", esquemaValido({ formacao: "4-4-4" }));
    assert.equal(r.status, 400);
    assert.match(r.corpo.erro, /10/);
  });

  test("campo ausente devolve 400 da validação de forma", async () => {
    const r = await req("POST", "/api/esquemas", { nome: "Sem formação" });
    assert.equal(r.status, 400);
    assert.ok("erro" in r.corpo);
  });

  test("tipo errado no campo devolve 400", async () => {
    const r = await req("POST", "/api/esquemas", esquemaValido({ nome: 42 }));
    assert.equal(r.status, 400);
  });
});

describe("leitura e escrita", () => {
  test("obtém por id", async () => {
    const criado = await criar();
    const r = await req("GET", `/api/esquemas/${criado.id}`);
    assert.equal(r.status, 200);
    assert.equal(r.corpo.id, criado.id);
  });

  test("obter inexistente devolve 404 em JSON", async () => {
    const r = await req("GET", "/api/esquemas/9999");
    assert.equal(r.status, 404);
    assert.ok("erro" in r.corpo);
  });

  test("atualiza e preserva criado_em", async () => {
    const criado = await criar();
    const r = await req("PUT", `/api/esquemas/${criado.id}`, esquemaValido({ nome: "Outro" }));
    assert.equal(r.status, 200);
    assert.equal(r.corpo.nome, "Outro");
    assert.equal(r.corpo.criado_em, criado.criado_em);
  });

  test("atualizar inexistente devolve 404", async () => {
    const r = await req("PUT", "/api/esquemas/9999", esquemaValido());
    assert.equal(r.status, 404);
  });

  test("exclui com 204 sem corpo", async () => {
    const criado = await criar();
    const r = await req("DELETE", `/api/esquemas/${criado.id}`);
    assert.equal(r.status, 204);
    assert.equal(r.texto, "");
    assert.equal((await req("GET", `/api/esquemas/${criado.id}`)).status, 404);
  });

  test("excluir inexistente devolve 404", async () => {
    assert.equal((await req("DELETE", "/api/esquemas/9999")).status, 404);
  });

  test("duplica com 201", async () => {
    const criado = await criar({ nome: "Original" });
    const r = await req("POST", `/api/esquemas/${criado.id}/duplicar`);
    assert.equal(r.status, 201);
    assert.equal(r.corpo.nome, "Cópia de Original");
  });

  test("duplicar inexistente devolve 404", async () => {
    assert.equal((await req("POST", "/api/esquemas/9999/duplicar")).status, 404);
  });
});

describe("rotas de variação", () => {
  let esquema: Esquema;
  let variacaoId: number;

  beforeEach(async () => {
    esquema = await criar();
    variacaoId = esquema.variacoes[0].id;
  });

  test("cria variação com 201", async () => {
    const r = await req("POST", `/api/esquemas/${esquema.id}/variacoes`, { nome: "Escanteio" });
    assert.equal(r.status, 201);
    assert.equal(r.corpo.variacoes.at(-1)!.nome, "Escanteio");
  });

  test("recusa criar com chave fixa", async () => {
    const r = await req("POST", `/api/esquemas/${esquema.id}/variacoes`, { chave: "padrao", nome: "X" });
    assert.equal(r.status, 400);
  });

  test("atualiza variação com marcações", async () => {
    const r = await req("PUT", `/api/esquemas/${esquema.id}/variacoes/${variacaoId}`, {
      nome: "Padrão",
      bola: { x: 20, y: 75 },
      desenhos: [{ tipo: "mov", x1: 10, y1: 10, x2: 40, y2: 30 }],
      zonas: [{ time: "casa", x: 5, y: 5, largura: 25, altura: 30 }],
      anotacoes: [{ texto: "Troca de lado", x: 50, y: 20 }],
    });
    assert.equal(r.status, 200);
    const salva = r.corpo.variacoes.find((v) => v.id === variacaoId)!;
    assert.deepEqual(salva.bola, { x: 20, y: 75 });
    assert.equal(salva.desenhos.length, 1);
    assert.equal(salva.zonas[0].time, "casa");
    assert.equal(salva.anotacoes[0].texto, "Troca de lado");
  });

  test("grava o traço livre com os pontos; sem pontos é recusado", async () => {
    const livre = { tipo: "livre", x1: 10, y1: 10, x2: 30, y2: 12, pontos: [10, 10, 20, 15, 30, 12] };
    const caminho = `/api/esquemas/${esquema.id}/variacoes/${variacaoId}`;
    const r = await req("PUT", caminho, { nome: "Padrão", desenhos: [livre] });
    assert.equal(r.status, 200, r.texto);
    assert.deepEqual(r.corpo.variacoes.find((v) => v.id === variacaoId)!.desenhos, [livre]);
    const semPontos = await req("PUT", caminho, { nome: "Padrão", desenhos: [{ ...livre, pontos: [10, 10] }] });
    assert.equal(semPontos.status, 400);
  });

  test("grava o nome do jogador, e trocar a formação o mantém", async () => {
    const base = esquema.variacoes[0];
    const casa = base.casa.map((j, i) => (i === 0 ? { ...j, nome: "  Pedronly " } : j));
    const r = await req("PUT", `/api/esquemas/${esquema.id}/variacoes/${variacaoId}`, { ...base, casa });
    assert.equal(r.status, 200, r.texto);
    const numero = base.casa[0].numero;
    assert.equal(r.corpo.variacoes[0].casa.find((j) => j.numero === numero)!.nome, "Pedronly");

    const trocada = await req("PUT", `/api/esquemas/${esquema.id}`, esquemaValido({ formacao: "4-4-2" }));
    assert.equal(trocada.status, 200, trocada.texto);
    assert.equal(trocada.corpo.variacoes[0].casa.find((j) => j.numero === numero)?.nome, "Pedronly");
  });

  test("grava as etapas da jogada, e duplicar leva junto", async () => {
    const base = esquema.variacoes[0];
    const titular = base.casa.find((j) => j.em_campo)!;
    const etapas = [
      {
        bola: { x: 60, y: 40 },
        posicoes: [{ time: "casa", numero: titular.numero, x: 70, y: 45 }],
        desenhos: [{ tipo: "passe", x1: 50, y1: 50, x2: 60, y2: 40, pontos: null }],
        zonas: [{ time: "neutra", x: 60, y: 20, largura: 20, altura: 30 }],
        anotacoes: [{ texto: "Chute", x: 80, y: 30 }],
      },
      { bola: { x: 97, y: 50 }, posicoes: [], desenhos: [], zonas: [], anotacoes: [] },
    ];
    const r = await req("PUT", `/api/esquemas/${esquema.id}/variacoes/${variacaoId}`, {
      nome: base.nome,
      casa: base.casa,
      visitante: base.visitante,
      etapas,
    });
    assert.equal(r.status, 200, r.texto);
    assert.deepEqual(r.corpo.variacoes.find((v) => v.id === variacaoId)!.etapas, etapas);
    assert.ok(r.corpo.variacoes.filter((v) => v.id !== variacaoId).every((v) => v.etapas.length === 0));

    const copia = await req("POST", `/api/esquemas/${esquema.id}/duplicar`);
    assert.deepEqual(copia.corpo.variacoes[0].etapas, etapas);
  });

  test("recusa etapa demais, jogador fora de campo e zona fora do campo", async () => {
    const base = esquema.variacoes[0];
    const url = `/api/esquemas/${esquema.id}/variacoes/${variacaoId}`;
    const comEtapas = (etapas: unknown[]) => ({ nome: base.nome, casa: base.casa, visitante: base.visitante, etapas });
    const vazia = { bola: { x: 50, y: 50 } };

    let r = await req("PUT", url, comEtapas(Array(8).fill(vazia)));
    assert.equal(r.status, 400);
    assert.equal(r.corpo.erro, "A jogada tem no máximo 8 etapas, contando o início.");

    r = await req("PUT", url, comEtapas([{ ...vazia, posicoes: [{ time: "casa", numero: 99, x: 1, y: 1 }] }]));
    assert.equal(r.status, 400);
    assert.equal(r.corpo.erro, "A etapa 1 posiciona o jogador 99 (casa), que não está em campo.");

    r = await req("PUT", url, comEtapas([{ ...vazia, zonas: [{ x: 90, y: 10, largura: 20, altura: 5 }] }]));
    assert.equal(r.status, 400);
    assert.equal(r.corpo.erro, "A zona ultrapassa o limite do campo.");
  });

  test("trocar a formação descarta as etapas", async () => {
    const base = esquema.variacoes[0];
    const salva = await req("PUT", `/api/esquemas/${esquema.id}/variacoes/${variacaoId}`, {
      nome: base.nome,
      casa: base.casa,
      visitante: base.visitante,
      etapas: [{ bola: { x: 1, y: 1 } }],
    });
    assert.equal(salva.status, 200, salva.texto);
    const r = await req("PUT", `/api/esquemas/${esquema.id}`, { nome: esquema.nome, formacao: "4-4-2", tipo: esquema.tipo });
    assert.equal(r.status, 200, r.texto);
    assert.ok(r.corpo.variacoes.every((v) => v.etapas.length === 0));
  });

  test("desenho de tipo inválido devolve 400", async () => {
    const r = await req("PUT", `/api/esquemas/${esquema.id}/variacoes/${variacaoId}`, {
      nome: "X",
      desenhos: [{ tipo: "curva", x1: 1, y1: 1, x2: 2, y2: 2 }],
    });
    assert.equal(r.status, 400);
    assert.ok("erro" in r.corpo);
  });

  test("variação de outro esquema devolve 404", async () => {
    const outro = await criar({ nome: "Outro" });
    const r = await req("PUT", `/api/esquemas/${esquema.id}/variacoes/${outro.variacoes[0].id}`, { nome: "X" });
    assert.equal(r.status, 404);
  });

  test("exclui personalizada com 204", async () => {
    const nova = (await req("POST", `/api/esquemas/${esquema.id}/variacoes`, { nome: "Escanteio" })).corpo
      .variacoes.at(-1)!;
    const r = await req("DELETE", `/api/esquemas/${esquema.id}/variacoes/${nova.id}`);
    assert.equal(r.status, 204);
  });

  test("recusa excluir fixa com 400", async () => {
    const r = await req("DELETE", `/api/esquemas/${esquema.id}/variacoes/${variacaoId}`);
    assert.equal(r.status, 400);
    assert.ok("erro" in r.corpo);
  });
});

describe("erros de protocolo", () => {
  test("rota inexistente devolve JSON", async () => {
    const r = await req("GET", "/api/nao-existe");
    assert.equal(r.status, 404);
    assert.equal(r.corpo.erro, "Rota não encontrada.");
  });

  test("método não permitido devolve JSON", async () => {
    const r = await req("PATCH", "/api/esquemas");
    assert.equal(r.status, 405);
    assert.equal(r.corpo.erro, "Método não permitido nesta rota.");
  });
});

describe("sessão", () => {
  test("sem cookie devolve 401 em JSON", async () => {
    const r = await req("GET", "/api/esquemas", undefined, null);
    assert.equal(r.status, 401);
    assert.ok("erro" in r.corpo);
  });

  test("cookie com id de outra conta devolve 401", async () => {
    // A assinatura cobre o id: trocar o dono do token o invalida.
    const [nome, valor] = cookie.split("=");
    const [uid, exp, assinatura] = valor.split(".");
    const forjado = `${nome}=${Number(uid) + 1}.${exp}.${assinatura}`;
    const r = await fetch(`${BASE}/api/esquemas`, { headers: { cookie: forjado } });
    assert.equal(r.status, 401);
  });

  test("senha errada devolve 401", async () => {
    const r = await login(CONTAS.premium, "errada");
    assert.equal(r.status, 401);
    assert.ok("erro" in (await r.json()));
  });

  test("página sem sessão redireciona para o login", async () => {
    const r = await req("GET", "/", undefined, null);
    assert.equal(r.status, 307);
    assert.equal(new URL(r.headers.get("location")!, BASE).pathname, "/login");
  });

  test("logout expira o cookie", async () => {
    const r = await fetch(`${BASE}/api/auth/logout`, { method: "POST", headers: { cookie } });
    assert.equal(r.status, 204);
    assert.match(r.headers.getSetCookie()[0], /^sessao=;.*Expires=Thu, 01 Jan 1970/);
  });
});

describe("contas", () => {
  test("login ignora maiúsculas e espaços no email", async () => {
    assert.equal((await login(`  ${CONTAS.premium.toUpperCase()} `, SENHA)).status, 204);
  });

  test("uma conta não enxerga nem altera esquema de outra", async () => {
    const alheio = await criar();
    const outra = cookies.outra;
    assert.deepEqual((await req<Esquema[]>("GET", "/api/esquemas", undefined, outra)).corpo, []);
    for (const [metodo, caminho, corpo] of [
      ["GET", `/api/esquemas/${alheio.id}`],
      ["PUT", `/api/esquemas/${alheio.id}`, esquemaValido()],
      ["DELETE", `/api/esquemas/${alheio.id}`],
      ["POST", `/api/esquemas/${alheio.id}/duplicar`],
      ["POST", `/api/esquemas/${alheio.id}/variacoes`, { nome: "X" }],
      ["PUT", `/api/esquemas/${alheio.id}/variacoes/${alheio.variacoes[0].id}`, { nome: "X" }],
    ] as const) {
      assert.equal((await req(metodo, caminho, corpo, outra)).status, 404, `${metodo} ${caminho}`);
    }
    assert.equal((await req("GET", `/api/esquemas/${alheio.id}`)).status, 200);
  });

  test("conta free lê lista vazia e não grava nada", async () => {
    const free = cookies.free;
    assert.deepEqual((await req<Esquema[]>("GET", "/api/esquemas", undefined, free)).corpo, []);
    const r = await req("POST", "/api/esquemas", esquemaValido(), free);
    assert.equal(r.status, 403);
    assert.match(r.corpo.erro, /premium/);
    const [{ total }] = await sql`SELECT count(*)::int AS total FROM esquema`;
    assert.equal(total, 0);
  });

  test("conta promovida a premium passa a gravar sem novo login", async () => {
    const email = `promovida-${randomBytes(4).toString("hex")}@teste.local`;
    await sql`INSERT INTO usuario (email, senha_hash) VALUES (${email}, ${await gerarHashSenha(SENHA)})`;
    const sessao = cookieDe(await login(email, SENHA));
    assert.equal((await req("POST", "/api/esquemas", esquemaValido(), sessao)).status, 403);
    await sql`UPDATE usuario SET plano = 'premium' WHERE email = ${email}`;
    assert.equal((await req("POST", "/api/esquemas", esquemaValido(), sessao)).status, 201);
  });
});

describe("cadastro", () => {
  const novoConvite = async () => {
    const codigo = randomBytes(5).toString("hex").toUpperCase();
    await sql`INSERT INTO convite (codigo) VALUES (${codigo})`;
    return codigo;
  };
  const emailNovo = () => `novo-${randomBytes(4).toString("hex")}@teste.local`;

  test("convite válido cria conta free e já abre a sessão", async () => {
    const convite = await novoConvite();
    const r = await cadastrar({ convite: convite.toLowerCase(), email: emailNovo(), senha: SENHA });
    assert.equal(r.status, 201);
    const sessao = cookieDe(r);
    assert.equal((await req("GET", "/api/esquemas", undefined, sessao)).status, 200);
    assert.equal((await req("POST", "/api/esquemas", esquemaValido(), sessao)).status, 403);
  });

  test("convite só vale uma vez", async () => {
    const convite = await novoConvite();
    assert.equal((await cadastrar({ convite, email: emailNovo(), senha: SENHA })).status, 201);
    const r = await cadastrar({ convite, email: emailNovo(), senha: SENHA });
    assert.equal(r.status, 400);
    assert.equal((await r.json()).erro, "Convite inválido ou já usado.");
  });

  test("email já cadastrado devolve 409 e não gasta o convite", async () => {
    const convite = await novoConvite();
    const r = await cadastrar({ convite, email: CONTAS.free, senha: SENHA });
    assert.equal(r.status, 409);
    const [{ usado_em }] = await sql`SELECT usado_em FROM convite WHERE codigo = ${convite}`;
    assert.equal(usado_em, null);
  });

  test("senha curta e email inválido devolvem 400", async () => {
    const convite = await novoConvite();
    assert.equal((await cadastrar({ convite, email: emailNovo(), senha: "curta" })).status, 400);
    assert.equal((await cadastrar({ convite, email: "sem-arroba", senha: SENHA })).status, 400);
  });
});

describe("troca de senha", () => {
  test("troca a senha, invalida a antiga e mantém a sessão", async () => {
    const email = `senha-${randomBytes(4).toString("hex")}@teste.local`;
    const nova = randomBytes(12).toString("hex");
    await sql`INSERT INTO usuario (email, senha_hash, plano) VALUES (${email}, ${await gerarHashSenha(SENHA)}, 'premium')`;
    const sessao = cookieDe(await login(email, SENHA));

    assert.equal((await req("PATCH", "/api/auth/senha", { atual: "errada", nova }, sessao)).status, 401);
    assert.equal((await req("PATCH", "/api/auth/senha", { atual: SENHA, nova: "curta" }, sessao)).status, 400);
    assert.equal((await req("PATCH", "/api/auth/senha", { atual: SENHA, nova: SENHA }, sessao)).status, 400);
    assert.equal((await req("PATCH", "/api/auth/senha", { atual: SENHA, nova }, sessao)).status, 204);

    assert.equal((await login(email, SENHA)).status, 401);
    assert.equal((await login(email, nova)).status, 204);
    // A sessão aberta continua valendo: o cookie não depende da senha.
    assert.equal((await req("GET", "/api/esquemas", undefined, sessao)).status, 200);
  });

  test("sem sessão devolve 401", async () => {
    const r = await req("PATCH", "/api/auth/senha", { atual: SENHA, nova: "outra-senha-123" }, null);
    assert.equal(r.status, 401);
  });
});

describe("redefinição por email", () => {
  // Cada teste usa um X-Forwarded-For próprio: o limite de tentativas é por IP, e casos
  // diferentes não podem gastar a cota um do outro.
  const recuperacao = (metodo: string, corpo: unknown) =>
    fetch(`${BASE}/api/auth/recuperacao`, {
      method: metodo,
      headers: { "content-type": "application/json", "x-forwarded-for": randomBytes(8).toString("hex") },
      body: JSON.stringify(corpo),
    });

  async function conta(): Promise<string> {
    const email = `reset-${randomBytes(4).toString("hex")}@teste.local`;
    await sql`INSERT INTO usuario (email, senha_hash, plano) VALUES (${email}, ${await gerarHashSenha(SENHA)}, 'premium')`;
    return email;
  }

  /** Grava o link direto no banco: o token em claro só existiria no email. */
  async function token(email: string, validadeS = 3600): Promise<string> {
    const claro = randomBytes(32).toString("base64url");
    const hash = createHash("sha256").update(claro).digest("hex");
    await sql`INSERT INTO redefinicao (token_hash, usuario_id, expira_em)
      SELECT ${hash}, id, now() + make_interval(secs => ${validadeS}) FROM usuario WHERE email = ${email}`;
    return claro;
  }

  const links = (email: string) =>
    sql`SELECT r.token_hash FROM redefinicao r JOIN usuario u ON u.id = r.usuario_id WHERE u.email = ${email}`;

  test("pedido grava um link e o pedido novo invalida o anterior", async () => {
    const email = await conta();
    assert.equal((await recuperacao("POST", { email })).status, 204);
    const [primeiro] = await links(email);

    assert.equal((await recuperacao("POST", { email: email.toUpperCase() })).status, 204);
    const atuais = await links(email);
    assert.equal(atuais.length, 1);
    assert.notEqual(atuais[0].token_hash, primeiro.token_hash);
  });

  test("email sem conta responde 204 e não grava nada", async () => {
    const r = await recuperacao("POST", { email: "ninguem@teste.local" });
    assert.equal(r.status, 204);
    assert.equal((await links("ninguem@teste.local")).length, 0);
  });

  test("redefine a senha, consome o link e invalida a antiga", async () => {
    const email = await conta();
    const nova = randomBytes(12).toString("hex");
    const link = await token(email);

    assert.equal((await recuperacao("PATCH", { token: "inexistente", senha: nova })).status, 400);
    assert.equal((await recuperacao("PATCH", { token: link, senha: "curta" })).status, 400);
    // Senha recusada não gasta o link.
    assert.equal((await links(email)).length, 1);

    assert.equal((await recuperacao("PATCH", { token: link, senha: nova })).status, 204);
    assert.equal((await links(email)).length, 0);
    assert.equal((await login(email, SENHA)).status, 401);
    assert.equal((await login(email, nova)).status, 204);

    assert.equal((await recuperacao("PATCH", { token: link, senha: nova })).status, 400);
  });

  test("link expirado é recusado", async () => {
    const email = await conta();
    const link = await token(email, -60);
    const r = await recuperacao("PATCH", { token: link, senha: randomBytes(12).toString("hex") });
    assert.equal(r.status, 400);
    assert.equal((await login(email, SENHA)).status, 204);
  });

  test("GET não é permitido", async () => {
    assert.equal((await req("GET", "/api/auth/recuperacao", undefined, null)).status, 405);
  });
});

describe("transmissão ao vivo", () => {
  type Canal = {
    status: number;
    /** Próximo evento com esse nome que satisfaz `condicao`; os outros são descartados. */
    esperar: <T = unknown>(evento: string, condicao?: (dados: T) => boolean) => Promise<T>;
    fechar: () => void;
  };
  const abertos: Canal[] = [];

  async function canal(caminho: string, sessao: string | null = null): Promise<Canal> {
    const controle = new AbortController();
    const r = await fetch(BASE + caminho, { headers: sessao ? { cookie: sessao } : {}, signal: controle.signal });
    const fila: { evento: string; dados: unknown }[] = [];
    let avisar = () => {};
    if (r.ok) {
      (async () => {
        const leitor = r.body!.pipeThrough(new TextDecoderStream()).getReader();
        let resto = "";
        try {
          for (;;) {
            const { value, done } = await leitor.read();
            if (done) return;
            resto += value;
            let fim: number;
            while ((fim = resto.indexOf("\n\n")) >= 0) {
              const bloco = resto.slice(0, fim);
              resto = resto.slice(fim + 2);
              const evento = /^event: (.*)$/m.exec(bloco)?.[1];
              if (evento) fila.push({ evento, dados: JSON.parse(/^data: (.*)$/m.exec(bloco)![1]) });
            }
            avisar();
          }
        } catch {
          // Leitura interrompida pelo fechar() do próprio teste.
        }
      })();
    }
    const c: Canal = {
      status: r.status,
      esperar: (evento, condicao = () => true) =>
        new Promise((resolver, rejeitar) => {
          const limite = setTimeout(() => rejeitar(new Error(`evento "${evento}" não chegou`)), 3000);
          const conferir = () => {
            while (fila.length) {
              const item = fila.shift()!;
              if (item.evento === evento && condicao(item.dados as never)) {
                clearTimeout(limite);
                avisar = () => {};
                resolver(item.dados as never);
                return;
              }
            }
          };
          avisar = conferir;
          conferir();
        }),
      fechar: () => controle.abort(),
    };
    abertos.push(c);
    return c;
  }

  after(() => abertos.forEach((c) => c.fechar()));

  async function transmitir() {
    const r = await req<{ token: string; edicao: string }>("POST", "/api/transmissao", undefined, cookies.premium);
    assert.equal(r.status, 201, r.texto);
    const dono = await canal("/api/transmissao/eventos", cookies.premium);
    assert.equal(dono.status, 200);
    return { token: r.corpo.token, edicao: r.corpo.edicao, dono };
  }

  const cena = {
    plano: "Saída de bola",
    variacao: {
      id: 91,
      chave: "padrao",
      nome: "Padrão",
      casa: [{ id: 7, numero: 9, papel: "ATA", em_campo: true, x: 60, y: 40 }],
      visitante: [],
      bola: { x: 50, y: 50 },
      desenhos: [{ tipo: "passe", x1: 10, y1: 10, x2: 20, y2: 20, ordem: 0 }],
      zonas: [],
      anotacoes: [{ texto: "Pressão", x: 30, y: 30, ordem: 0 }],
    },
    anotacoesDoPlano: "segredo",
  };

  test("só a conta premium transmite", async () => {
    assert.equal((await req("POST", "/api/transmissao", undefined, null)).status, 401);
    assert.equal((await req("POST", "/api/transmissao", undefined, cookies.free)).status, 403);
    const r = await req<{ token: string; edicao: string }>("POST", "/api/transmissao", undefined, cookies.premium);
    assert.equal(r.status, 201);
    assert.match(r.corpo.token, /^[\w-]{32}$/);
    assert.match(r.corpo.edicao, /^[\w-]{32}$/);
    assert.notEqual(r.corpo.edicao, r.corpo.token);
  });

  test("link inexistente responde 404", async () => {
    assert.equal((await canal("/api/transmissao/inventado/eventos")).status, 404);
    const r = await req("POST", "/api/transmissao/inventado/cursor", { id: "a", chave: "b", x: 1, y: 1 }, null);
    assert.equal(r.status, 404);
  });

  test("visitante recebe só o que aparece no campo e não grava nada", async () => {
    const { token } = await transmitir();
    const visitante = await canal(`/api/transmissao/${token}/eventos`);
    assert.equal(visitante.status, 200);
    assert.equal(await visitante.esperar("cena"), null);

    assert.equal((await req("PUT", "/api/transmissao", cena, cookies.premium)).status, 204);
    assert.deepEqual(await visitante.esperar("cena"), {
      plano: "Saída de bola",
      variacao: {
        nome: "Padrão",
        casa: [{ numero: 9, papel: "ATA", arquetipo: null, nome: null, em_campo: true, x: 60, y: 40 }],
        visitante: [],
        bola: { x: 50, y: 50 },
        desenhos: [{ tipo: "passe", x1: 10, y1: 10, x2: 20, y2: 20, pontos: null }],
        zonas: [],
        anotacoes: [{ texto: "Pressão", x: 30, y: 30 }],
      },
      animando: false,
      quadro: 0,
    });

    // Sem cookie de conta, o link não abre nenhuma escrita.
    assert.equal((await req("PUT", "/api/transmissao", cena, null)).status, 401);
    assert.equal((await req("POST", "/api/esquemas", esquemaValido(), null)).status, 401);
    assert.equal((await req("POST", "/api/esquemas", esquemaValido({ variacoes: [cena.variacao] }), null)).status, 401);
  });

  test("cursor do visitante chega ao dono com presença; chave errada é recusada", async () => {
    const { token, dono } = await transmitir();
    const visitante = await canal(`/api/transmissao/${token}/eventos`);
    const eu = await visitante.esperar<{ id: string; chave: string; nome: string }>("voce");
    assert.equal(eu.nome, "Visitante 1");

    const pessoas = await dono.esperar<{ id: string; dono: boolean }[]>("presenca", (p) => p.length === 2);
    assert.ok(pessoas.some((p) => p.id === eu.id && !p.dono));

    const cursor = `/api/transmissao/${token}/cursor`;
    assert.equal((await req("POST", cursor, { id: eu.id, chave: "errada", x: 40, y: 20 }, null)).status, 404);
    assert.equal((await req("POST", cursor, { id: eu.id, chave: eu.chave, x: 140, y: 20 }, null)).status, 400);
    assert.equal((await req("POST", cursor, { id: eu.id, chave: eu.chave, x: 40, y: 20 }, null)).status, 204);
    await dono.esperar<{ id: string; x: number }[]>("cursores", (lista) =>
      lista.some((c) => c.id === eu.id && c.x === 40),
    );
  });

  test("link de editar repassa a cena alterada só ao dono; o de assistir não edita", async () => {
    const { token, edicao, dono } = await transmitir();
    const leitor = await canal(`/api/transmissao/${token}/eventos`);
    const editor = await canal(`/api/transmissao/${edicao}/eventos`);
    const euLeitor = await leitor.esperar<{ id: string; chave: string; editor: boolean }>("voce");
    const euEditor = await editor.esperar<{ id: string; chave: string; editor: boolean }>("voce");
    assert.equal(euLeitor.editor, false);
    assert.equal(euEditor.editor, true);

    const alterada = { ...cena.variacao, bola: { x: 70, y: 20 } };
    const corpo = (eu: { id: string; chave: string }, extra = {}) => ({ id: eu.id, chave: eu.chave, quadro: 3, variacao: alterada, ...extra });
    assert.equal((await req("POST", `/api/transmissao/${token}/edicao`, corpo(euLeitor), null)).status, 404);
    assert.equal((await req("POST", `/api/transmissao/${edicao}/edicao`, corpo(euEditor, { chave: "errada" }), null)).status, 404);
    assert.equal((await req("POST", `/api/transmissao/${edicao}/edicao`, corpo(euEditor, { quadro: -1 }), null)).status, 400);
    assert.equal((await req("POST", `/api/transmissao/${edicao}/edicao`, corpo(euEditor), null)).status, 204);

    const recebida = await dono.esperar<{ quadro: number; variacao: { bola: unknown; nome?: string } }>("edicao");
    assert.equal(recebida.quadro, 3);
    assert.deepEqual(recebida.variacao.bola, { x: 70, y: 20 });
    // Só o conteúdo do campo passa: nome e ids da variação ficam de fora.
    assert.equal(recebida.variacao.nome, undefined);
  });

  test("parar encerra para quem assiste e mata os links", async () => {
    const { token, edicao } = await transmitir();
    const visitante = await canal(`/api/transmissao/${token}/eventos`);
    await visitante.esperar("voce");
    assert.equal((await req("DELETE", "/api/transmissao", undefined, cookies.premium)).status, 204);
    await visitante.esperar("encerrada");
    assert.equal((await canal(`/api/transmissao/${token}/eventos`)).status, 404);
    assert.equal((await canal(`/api/transmissao/${edicao}/eventos`)).status, 404);
  });

  test("página de exibição não carrega o cliente da API", async () => {
    const { token } = await transmitir();
    const pagina = await req("GET", `/v/${token}`, undefined, null);
    assert.equal(pagina.status, 200);
    const scripts = [...pagina.texto.matchAll(/src="(\/_next\/static\/[^"]+\.js)"/g)].map((m) => m[1]);
    assert.ok(scripts.length > 0);
    for (const script of scripts) {
      const codigo = await (await fetch(BASE + script)).text();
      assert.ok(!codigo.includes("/esquemas"), `${script} traz chamadas da API de esquemas`);
      assert.ok(!codigo.includes('"/transmissao"'), `${script} traz o controle do dono`);
    }

    const encerrada = await req("GET", "/v/inventado", undefined, null);
    assert.equal(encerrada.status, 200);
    assert.match(encerrada.texto, /Transmissão encerrada/);
  });
});

describe("painel admin", () => {
  const comoOwner = <T = Corpo>(metodo: string, caminho: string, corpo?: unknown) =>
    req<T>(metodo, caminho, corpo, cookies.owner);

  async function contaAvulsa(): Promise<{ id: number; email: string }> {
    const email = `admin-${randomBytes(4).toString("hex")}@teste.local`;
    const [{ id }] = await sql`INSERT INTO usuario (email, senha_hash) VALUES (${email}, ${await gerarHashSenha(SENHA)}) RETURNING id`;
    return { id, email };
  }

  test("só o owner entra: 401 sem sessão, 403 para as outras contas, página some", async () => {
    assert.equal((await req("GET", "/api/admin/usuarios", undefined, null)).status, 401);
    for (const sessao of [cookies.premium, cookies.free]) {
      assert.equal((await req("GET", "/api/admin/usuarios", undefined, sessao)).status, 403);
      assert.equal((await req("POST", "/api/admin/convites", { quantidade: 1 }, sessao)).status, 403);
      assert.equal((await req("GET", "/api/admin/auditoria", undefined, sessao)).status, 403);
    }
    assert.equal((await req("GET", "/admin", undefined, cookies.premium)).status, 404);
    assert.equal((await comoOwner("GET", "/admin")).status, 200);
  });

  test("gera, lista e revoga convite; convite usado não se revoga", async () => {
    const r = await comoOwner<{ codigos: string[] }>("POST", "/api/admin/convites", { quantidade: 2 });
    assert.equal(r.status, 201, r.texto);
    const [pendente, usado] = r.corpo.codigos;
    assert.equal((await comoOwner("POST", "/api/admin/convites", { quantidade: 21 })).status, 400);

    const email = `convidado-${randomBytes(4).toString("hex")}@teste.local`;
    assert.equal((await cadastrar({ convite: usado, email, senha: SENHA })).status, 201);

    type Convite = { codigo: string; usado_em: string | null; email: string | null };
    const lista = await comoOwner<Convite[]>("GET", "/api/admin/convites");
    assert.equal(lista.corpo.find((c) => c.codigo === usado)!.email, email);
    assert.equal(lista.corpo.find((c) => c.codigo === pendente)!.usado_em, null);

    assert.equal((await comoOwner("DELETE", `/api/admin/convites/${usado}`)).status, 404);
    assert.equal((await comoOwner("DELETE", `/api/admin/convites/${pendente}`)).status, 204);
    assert.equal((await sql`SELECT 1 FROM convite WHERE codigo = ${pendente}`).length, 0);
  });

  test("troca o plano e lista as contas com papel e planos salvos", async () => {
    const alvo = await contaAvulsa();
    const url = `/api/admin/usuarios/${alvo.id}`;
    assert.equal((await comoOwner("PATCH", url, { plano: "vip" })).status, 400);
    assert.equal((await comoOwner("PATCH", url, { plano: "premium" })).status, 204);
    assert.equal((await comoOwner("PATCH", "/api/admin/usuarios/99999", { plano: "free" })).status, 404);

    type Conta = { id: number; email: string; plano: string; papel: string; planos: number };
    const lista = await comoOwner<Conta[]>("GET", "/api/admin/usuarios");
    const conta = lista.corpo.find((u) => u.id === alvo.id)!;
    assert.deepEqual([conta.plano, conta.papel, conta.planos], ["premium", "usuario", 0]);
    assert.equal(lista.corpo.find((u) => u.email === CONTAS.owner)!.papel, "owner");
  });

  test("exclui conta só com o email digitado; owner não é excluído", async () => {
    const alvo = await contaAvulsa();
    const url = `/api/admin/usuarios/${alvo.id}`;
    assert.equal((await comoOwner("DELETE", url, { email: "outro@teste.local" })).status, 400);
    assert.equal((await comoOwner("DELETE", url, { email: alvo.email.toUpperCase() })).status, 204);
    assert.equal((await sql`SELECT 1 FROM usuario WHERE id = ${alvo.id}`).length, 0);

    const [{ id: ownerId }] = await sql`SELECT id FROM usuario WHERE email = ${CONTAS.owner}`;
    assert.equal((await comoOwner("DELETE", `/api/admin/usuarios/${ownerId}`, { email: CONTAS.owner })).status, 400);
  });

  test("manda o link de redefinição sem tocar na senha", async () => {
    const alvo = await contaAvulsa();
    const [antes] = await sql`SELECT senha_hash FROM usuario WHERE id = ${alvo.id}`;
    assert.equal((await comoOwner("POST", `/api/admin/usuarios/${alvo.id}/redefinicao`)).status, 204);
    assert.equal((await sql`SELECT 1 FROM redefinicao WHERE usuario_id = ${alvo.id}`).length, 1);
    const [depois] = await sql`SELECT senha_hash FROM usuario WHERE id = ${alvo.id}`;
    assert.equal(depois.senha_hash, antes.senha_hash);
  });

  test("auditoria registra quem fez o quê, a mais recente primeiro", async () => {
    const alvo = await contaAvulsa();
    await comoOwner("PATCH", `/api/admin/usuarios/${alvo.id}`, { plano: "premium" });
    const r = await comoOwner<{ ator: string; acao: string; alvo: string }[]>("GET", "/api/admin/auditoria");
    assert.equal(r.status, 200);
    const [ultimo] = r.corpo;
    assert.deepEqual([ultimo.ator, ultimo.acao, ultimo.alvo], [CONTAS.owner, "plano: premium", alvo.email]);
  });
});
