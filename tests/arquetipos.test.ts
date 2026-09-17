// Arquétipo é do jogador, não da posição: trocar a formação reposiciona os times sem perdê-lo.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ARQUETIPOS, ARQUETIPOS_POR_CLASSE } from "../lib/dominio";
import { variacoesDaFormacao } from "../lib/regras";

test("cada arquétipo aparece uma vez só, e a lista plana cobre todas as classes", () => {
  const nomes = Object.values(ARQUETIPOS_POR_CLASSE).flat();
  assert.equal(new Set(nomes).size, nomes.length);
  assert.deepEqual([...ARQUETIPOS], nomes);
});

test("a formação nova nasce sem arquétipo, para o chamador reaplicar o que havia", () => {
  const variacoes = variacoesDaFormacao("4-4-2", ["Pressão"]);
  assert.ok(variacoes.length >= 2);
  for (const v of variacoes) {
    assert.ok(v.jogadores.every((j) => j.arquetipo === null));
  }
});

test("todo arquétipo tem glifo", async () => {
  const { iconeDoArquetipo } = await import("../components/quadro/arquetipos");
  const semIcone = ARQUETIPOS.filter((a) => !iconeDoArquetipo(a));
  assert.deepEqual(semIcone, []);
});
