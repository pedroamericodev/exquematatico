// Etapas da jogada no editor: materializar, voltar ao formato guardado e sincronizar o elenco.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { Esquema } from "../lib/esquemas";
import { estadoInicial, reducer } from "../lib/quadro/estado";
import { etapasDe, quadrosDe, sincronizar } from "../lib/quadro/etapas";

type VariacaoGuardada = Esquema["variacoes"][number];

const jogador = (numero: number, x: number | null, y: number | null) => ({
  numero,
  papel: "MEI",
  arquetipo: null,
  nome: null,
  em_campo: x !== null,
  x,
  y,
});

const variacao: VariacaoGuardada = {
  id: 1,
  chave: "custom",
  nome: "Saída",
  bola: { x: 50, y: 50 },
  casa: [jogador(1, 10, 50), jogador(9, 60, 40), jogador(12, null, null)],
  visitante: [jogador(4, 80, 50)],
  desenhos: [{ tipo: "passe", pontos: null, x1: 50, y1: 50, x2: 60, y2: 40 }],
  zonas: [],
  anotacoes: [],
  etapas: [
    {
      bola: { x: 60, y: 40 },
      posicoes: [{ time: "casa", numero: 9, x: 70, y: 45 }],
      desenhos: [],
      zonas: [],
      anotacoes: [{ texto: "Chute", x: 80, y: 30 }],
    },
  ],
};

describe("quadrosDe / etapasDe", () => {
  test("etapa sem posição de um jogador mantém onde ele estava", () => {
    const [inicio, etapa] = quadrosDe(variacao);
    assert.deepEqual(inicio.desenhos, variacao.desenhos);
    assert.deepEqual(etapa.bola, { x: 60, y: 40 });
    assert.deepEqual(
      etapa.casa.map((j) => [j.numero, j.x, j.y]),
      [
        [1, 10, 50],
        [9, 70, 45],
        [12, null, null],
      ],
    );
    assert.deepEqual(etapa.visitante[0], variacao.visitante[0]);
    assert.deepEqual(etapa.desenhos, []);
    assert.equal(etapa.anotacoes[0].texto, "Chute");
  });

  test("ida e volta preserva os quadros", () => {
    const quadros = quadrosDe(variacao);
    assert.deepEqual(quadrosDe({ ...variacao, etapas: etapasDe(quadros) }), quadros);
  });
});

describe("sincronizar", () => {
  test("elenco vale para todas as etapas; posições das outras ficam", () => {
    const quadros = quadrosDe(variacao);
    const editado = structuredClone(quadros[1]);
    editado.casa[0].papel = "GOL";
    editado.casa[0].x = 15;
    Object.assign(editado.casa[1], { em_campo: false, x: null, y: null });

    const [inicio, etapa] = sincronizar(quadros, 1, editado);
    assert.deepEqual(etapa, editado);
    assert.deepEqual(inicio.casa[0], { numero: 1, papel: "GOL", arquetipo: null, nome: null, em_campo: true, x: 10, y: 50 });
    assert.deepEqual(inicio.casa[1], { numero: 9, papel: "MEI", arquetipo: null, nome: null, em_campo: false, x: null, y: null });
    assert.deepEqual(inicio.desenhos, variacao.desenhos);
  });

  test("jogador que entra aparece nas outras etapas onde foi posto", () => {
    const quadros = quadrosDe(variacao);
    const editado = structuredClone(quadros[0]);
    editado.visitante.push(jogador(7, 30, 30));
    const [, etapa] = sincronizar(quadros, 0, editado);
    assert.deepEqual(etapa.visitante.map((j) => [j.numero, j.x, j.y]), [
      [4, 80, 50],
      [7, 30, 30],
    ]);
  });
});

describe("reducer com etapas", () => {
  const esquema: Esquema = {
    id: 1,
    nome: "Plano",
    formacao: "4-3-3",
    tipo: "ofensivo",
    pro_clubs: false,
    anotacoes: "",
    criado_em: "2026-09-12T00:00:00+00:00",
    variacoes: [{ ...variacao, etapas: [] }],
  };

  test("etapa nova parte das posições, sem marcações, e editar não mexe no início", () => {
    let e = reducer(estadoInicial, { tipo: "carregado", esquemas: [esquema], preservarSujo: false });
    assert.equal(e.quadros.length, 1);

    e = reducer(e, { tipo: "novaEtapa" });
    assert.equal(e.etapa, 1);
    assert.equal(e.quadros.length, 2);
    assert.deepEqual(e.variacao!.desenhos, []);
    assert.deepEqual(e.variacao!.casa, variacao.casa);
    assert.ok(e.sujo);

    e = reducer(e, {
      tipo: "alterar",
      mutar: (v) => {
        v.casa[0].x = 33;
      },
    });
    assert.equal(e.quadros[1].casa[0].x, 33);
    assert.equal(e.quadros[0].casa[0].x, 10);

    e = reducer(e, { tipo: "irParaEtapa", indice: 0 });
    assert.equal(e.variacao!.casa[0].x, 10);
    assert.deepEqual(e.variacao!.desenhos, variacao.desenhos);

    e = reducer(e, { tipo: "irParaEtapa", indice: 1 });
    e = reducer(e, { tipo: "excluirEtapa" });
    assert.equal(e.etapa, 0);
    assert.equal(e.quadros.length, 1);
  });

  test("desfazer até o estado salvo limpa o sujo", () => {
    let e = reducer(estadoInicial, { tipo: "carregado", esquemas: [esquema], preservarSujo: false });
    e = reducer(e, { tipo: "alterar", mutar: (v) => void (v.bola = { x: 1, y: 1 }) });
    assert.ok(e.sujo);
    e = reducer(e, { tipo: "desfazer", direcao: "desfazer" });
    assert.equal(e.sujo, false);
  });
});
