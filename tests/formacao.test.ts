// Paridade com o formacao.py do MVP. A fixture foi gerada rodando o código Python original;
// as constantes de posicionamento foram calibradas olhando a tela e precisam bater exatamente.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { aplicarDeslocamento, analisar, FormacaoInvalida, gerarTime, type Posicao } from "../lib/formacao";

type Fixture = {
  validas: Record<string, Record<"casa" | "visitante", Record<string, Posicao[]>>>;
  invalidas: Record<string, string | null>;
};

const fixture: Fixture = JSON.parse(
  readFileSync(new URL("./fixtures/formacoes.json", import.meta.url), "utf8"),
);

describe("gerarTime + aplicarDeslocamento", () => {
  for (const [formacao, times] of Object.entries(fixture.validas)) {
    test(`'${formacao}'`, () => {
      for (const [time, variacoes] of Object.entries(times)) {
        const adversario = time === "visitante";
        const base = gerarTime(formacao, adversario);
        for (const [chave, esperado] of Object.entries(variacoes)) {
          assert.deepEqual(aplicarDeslocamento(base, chave, adversario), esperado, `${time} ${chave}`);
        }
      }
    });
  }
});

describe("analisar", () => {
  for (const [formacao, mensagem] of Object.entries(fixture.invalidas)) {
    test(`'${formacao}'`, () => {
      if (mensagem === null) {
        assert.doesNotThrow(() => analisar(formacao));
        return;
      }
      assert.throws(() => analisar(formacao), (e: unknown) => {
        assert.ok(e instanceof FormacaoInvalida);
        assert.equal(e.message, mensagem);
        return true;
      });
    });
  }
});
