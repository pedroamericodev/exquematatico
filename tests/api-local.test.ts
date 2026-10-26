// A API local roda as mesmas regras do servidor. Conta free: uma tática em memória. Sem banco:
// várias táticas, gravadas no armazenamento do navegador.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CHAVE_ARMAZENAMENTO,
  criarApiLocal,
  MENSAGEM_ARMAZENAMENTO,
  MENSAGEM_SALVAR,
  MENSAGEM_UMA_TATICA,
} from "../lib/api-local";

const dados = { nome: "Treino", formacao: "4-3-3", tipo: "ofensivo", anotacoes: "" };

test("cria uma tática com o Padrão e recusa a segunda", async () => {
  const api = criarApiLocal();
  const criado = await api.criarEsquema(dados);
  assert.deepEqual(
    criado.variacoes.map((v) => v.chave),
    ["padrao"],
  );
  assert.equal(criado.variacoes[0].casa.length, 11);
  await assert.rejects(api.criarEsquema({ ...dados, nome: "Outro" }), { message: MENSAGEM_UMA_TATICA });
  await assert.rejects(api.duplicarEsquema(criado.id), { message: MENSAGEM_UMA_TATICA });
  assert.equal((await api.listarEsquemas("")).length, 1);
  assert.equal((await api.listarEsquemas("defensivo")).length, 0);
});

test("usa a validação do servidor", async () => {
  const api = criarApiLocal();
  await assert.rejects(api.criarEsquema({ ...dados, formacao: "4-4-3" }), /soma 11 jogadores/);
  await assert.rejects(api.criarEsquema({ ...dados, nome: "  " }), { message: "O campo 'nome' é obrigatório." });
});

test("nada é salvo e a resposta não expõe o estado interno", async () => {
  const api = criarApiLocal();
  const criado = await api.criarEsquema(dados);
  await assert.rejects(api.atualizarVariacao(criado.id, criado.variacoes[0].id, {}), { message: MENSAGEM_SALVAR });
  criado.variacoes[0].casa[0].x = 99;
  assert.equal((await api.obterEsquema(criado.id)).variacoes[0].casa[0].x, 6);
});

test("variação nova copia o Padrão, que não sai", async () => {
  const api = criarApiLocal();
  const criado = await api.criarEsquema(dados);
  assert.deepEqual(criado.variacoes.map((v) => v.nome), ["Padrão"]);
  const comNova = await api.criarVariacao(criado.id, { nome: "Pressão" });
  const nova = comNova.variacoes.at(-1)!;
  assert.equal(nova.chave, "custom");
  assert.deepEqual(nova.casa, comNova.variacoes[0].casa);
  await assert.rejects(api.excluirVariacao(criado.id, criado.variacoes[0].id), /não podem ser excluídas/);
  await api.excluirVariacao(criado.id, nova.id);
  assert.equal((await api.obterEsquema(criado.id)).variacoes.length, 1);

  // Pela situação Personalizada do diálogo também: nada gerado pela formação, tudo do Padrão.
  const comPersonalizada = await api.criarVariacao(criado.id, { nome: "Bloco baixo", situacao: "personalizada" });
  const { casa, visitante, bola } = comPersonalizada.variacoes.at(-1)!;
  const padrao = comPersonalizada.variacoes[0];
  assert.deepEqual({ casa, visitante, bola }, { casa: padrao.casa, visitante: padrao.visitante, bola: padrao.bola });
});

test("escanteio põe a casa no ataque e deixa o adversário fora de campo", async () => {
  const api = criarApiLocal();
  const criado = await api.criarEsquema(dados);
  const comNova = await api.criarVariacao(criado.id, { nome: "Escanteio E", situacao: "escanteio_e" });
  const nova = comNova.variacoes.at(-1)!;
  assert.equal(nova.visitante.length, 0);
  assert.equal(nova.casa.filter((j) => j.em_campo).length, 11);
  // A bola fica na bandeirinha de cima; o time, todo no campo de ataque menos o goleiro.
  assert.ok(nova.bola.x > 90 && nova.bola.y < 10);
  // A maioria sobe para a área; os últimos ficam atrás, cobrindo o contra-ataque.
  const linha = nova.casa.filter((j) => j.papel !== "GOL");
  assert.ok(linha.filter((j) => j.x! > 70).length >= 6);
  assert.ok(linha.every((j) => j.x! > 30));
});

test("trocar a formação regenera e mantém o nome das personalizadas", async () => {
  const api = criarApiLocal();
  const criado = await api.criarEsquema(dados);
  await api.criarVariacao(criado.id, { nome: "Pressão" });
  const trocado = await api.atualizarEsquema(criado.id, { ...dados, formacao: "4-4-2" });
  assert.equal(trocado.formacao, "4-4-2");
  assert.deepEqual(
    trocado.variacoes.map((v) => v.nome),
    ["Padrão", "Pressão"],
  );
  assert.equal(trocado.variacoes[0].casa.filter((j) => j.papel === "ATA").length, 2);
});

test("excluir libera para criar outra", async () => {
  const api = criarApiLocal();
  const criado = await api.criarEsquema(dados);
  await api.excluirEsquema(criado.id);
  assert.deepEqual(await api.listarEsquemas(""), []);
  assert.equal((await api.criarEsquema(dados)).nome, "Treino");
});

function armazenamento() {
  const itens = new Map<string, string>();
  return {
    itens,
    getItem: (chave: string) => itens.get(chave) ?? null,
    setItem: (chave: string, valor: string) => void itens.set(chave, valor),
  };
}

test("com armazenamento, várias táticas sobrevivem a uma nova instância", async () => {
  const guardado = armazenamento();
  const api = criarApiLocal(guardado);
  const primeiro = await api.criarEsquema(dados);
  const segundo = await api.criarEsquema({ ...dados, nome: "Outro", tipo: "defensivo" });
  const copia = await api.duplicarEsquema(primeiro.id);
  assert.equal(copia.nome, "Cópia de Treino");
  assert.deepEqual(copia.variacoes.map((v) => v.nome), ["Padrão"]);
  assert.notEqual(copia.variacoes[0].id, primeiro.variacoes[0].id);

  const recarregada = criarApiLocal(guardado);
  assert.deepEqual(
    (await recarregada.listarEsquemas("")).map((e) => e.nome),
    ["Cópia de Treino", "Outro", "Treino"],
  );
  assert.deepEqual((await recarregada.listarEsquemas("defensivo")).map((e) => e.id), [segundo.id]);
  // Ids seguem depois dos gravados: o próximo não colide com nenhum existente.
  const terceiro = await recarregada.criarEsquema({ ...dados, nome: "Terceiro" });
  const ids = (await recarregada.listarEsquemas("")).flatMap((e) => [e.id, ...e.variacoes.map((v) => v.id)]);
  assert.equal(new Set(ids).size, ids.length);
  await recarregada.excluirEsquema(terceiro.id);
  assert.equal((await criarApiLocal(guardado).listarEsquemas("")).length, 3);
});

test("com armazenamento, salvar a variação grava e mantém a chave", async () => {
  const guardado = armazenamento();
  const api = criarApiLocal(guardado);
  const criado = await api.criarEsquema(dados);
  const padrao = criado.variacoes[0];
  const casa = padrao.casa.map((j, i) => (i ? j : { ...j, x: 12 }));
  const salvo = await api.atualizarVariacao(criado.id, padrao.id, {
    ...padrao,
    nome: "Base",
    chave: "custom",
    casa,
    bola: { x: 40, y: 60 },
  });
  assert.equal(salvo.variacoes[0].id, padrao.id);
  assert.equal(salvo.variacoes[0].chave, "padrao");
  const relido = (await criarApiLocal(guardado).obterEsquema(criado.id)).variacoes[0];
  assert.deepEqual([relido.nome, relido.casa[0].x, relido.bola], ["Base", 12, { x: 40, y: 60 }]);
});

test("armazenamento corrompido começa vazio; falha ao gravar vira erro", async () => {
  const guardado = armazenamento();
  guardado.itens.set(CHAVE_ARMAZENAMENTO, "{");
  assert.deepEqual(await criarApiLocal(guardado).listarEsquemas(""), []);

  const cheio = {
    getItem: () => null,
    setItem: () => {
      throw new Error("QuotaExceededError");
    },
  };
  await assert.rejects(criarApiLocal(cheio).criarEsquema(dados), { message: MENSAGEM_ARMAZENAMENTO });
});
