// Testes da função pura de filtro das listas de sugestões (sem navegador).
// Só dados fictícios. Rode com: npm test (em mobile/)
import test from "node:test";
import assert from "node:assert/strict";
import { filtrarOpcoes } from "../js/lista-busca.js";

const OPCOES = [
  "BALANÇA DIGITAL ALFA",
  "MONITOR ALFA MULTIPARAMETRICO",
  "MONITOR BETA PRO",
  "BOMBA BRAVO X1",
  "CADEIRA DELTA",
];

test("filtrar: acento na consulta ou na opção não atrapalha", () => {
  assert.deepEqual(filtrarOpcoes(OPCOES, "balanca"), ["BALANÇA DIGITAL ALFA"]);
  assert.deepEqual(filtrarOpcoes(OPCOES, "BALANÇA"), ["BALANÇA DIGITAL ALFA"]);
});

test("filtrar: várias palavras precisam estar todas presentes", () => {
  assert.deepEqual(filtrarOpcoes(OPCOES, "monit multi"), ["MONITOR ALFA MULTIPARAMETRICO"]);
  assert.deepEqual(filtrarOpcoes(OPCOES, "monitor alfa"), ["MONITOR ALFA MULTIPARAMETRICO"]);
  assert.deepEqual(filtrarOpcoes(OPCOES, "monitor bravo"), []);
});

test("filtrar: palavras separadas por vários espaços e espaços nas pontas", () => {
  assert.deepEqual(filtrarOpcoes(OPCOES, "  bomba    x1 "), ["BOMBA BRAVO X1"]);
});

test("filtrar: mantém a ordem original das opções", () => {
  const opcoes = ["ZETA ALFA", "ALFA ZETA", "ALFA BETA"];
  assert.deepEqual(filtrarOpcoes(opcoes, "alfa"), ["ZETA ALFA", "ALFA ZETA", "ALFA BETA"]);
  assert.deepEqual(filtrarOpcoes(opcoes, "alfa zeta"), ["ZETA ALFA", "ALFA ZETA"]);
});

test("filtrar: corta no limite informado", () => {
  const opcoes = ["ITEM 1", "ITEM 2", "ITEM 3", "ITEM 4"];
  assert.deepEqual(filtrarOpcoes(opcoes, "item", 2), ["ITEM 1", "ITEM 2"]);
});

test("filtrar: limite padrão é 60", () => {
  const opcoes = Array.from({ length: 100 }, (_, i) => `ITEM ${i}`);
  assert.equal(filtrarOpcoes(opcoes, "item").length, 60);
});

test("filtrar: consulta vazia devolve as primeiras opções até o limite", () => {
  assert.deepEqual(filtrarOpcoes(OPCOES, ""), OPCOES);
  assert.deepEqual(filtrarOpcoes(OPCOES, "   ", 2), ["BALANÇA DIGITAL ALFA", "MONITOR ALFA MULTIPARAMETRICO"]);
  assert.deepEqual(filtrarOpcoes(OPCOES, undefined, 1), ["BALANÇA DIGITAL ALFA"]);
});

test("filtrar: lista vazia e consulta sem resultado", () => {
  assert.deepEqual(filtrarOpcoes([], "qualquer"), []);
  assert.deepEqual(filtrarOpcoes(OPCOES, "inexistente"), []);
});
