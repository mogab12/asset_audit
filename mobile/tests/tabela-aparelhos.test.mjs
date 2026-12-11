// Testa a planilha de aparelhos fora do sistema (linhasTabela + gerarTabelaAparelhos),
// lendo o .xlsx de volta com SheetJS. Só dados fictícios. Rode com: npm test (em mobile/)
import { readFileSync } from "node:fs";
import vm from "node:vm";
import test from "node:test";
import assert from "node:assert/strict";

// Mesmo carregamento do SheetJS que logica.test.mjs (UMD num sandbox com module.exports).
const codigoXlsx = readFileSync(new URL("../js/vendor/xlsx.full.min.js", import.meta.url), "utf8");
const exportsCompartilhado = {};
const sandboxXlsx = { module: { exports: exportsCompartilhado }, exports: exportsCompartilhado };
vm.createContext(sandboxXlsx);
vm.runInContext(codigoXlsx, sandboxXlsx);
globalThis.XLSX = sandboxXlsx.module.exports;

const { linhasTabela } = await import("../js/aparelhos-fora.js");
const planilha = await import("../js/planilha.js");

const APARELHOS = [
  { id: 2, setor: "SETOR B", plano_descricao: "SUPORTE UNICO", fabricante: "", modelo: "",
    tipo_posse: "LOCADO", ns: "", patrimonio: "P-22", observacao: "", fotos: [] },
  { id: 1, setor: "SETOR A", plano_descricao: "MONITOR ALFA", fabricante: "ACME", modelo: "MULTI",
    tipo_posse: "PROPRIO", ns: "SN-0001", patrimonio: "", observacao: "", fotos: [] },
];

test("tabela de aparelhos: cabeçalho, ordem e valores lidos de volta do .xlsx", async () => {
  const blob = planilha.gerarTabelaAparelhos(linhasTabela(APARELHOS));
  assert.equal(blob.type, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");

  const livro = XLSX.read(new Uint8Array(await blob.arrayBuffer()), { type: "array" });
  // Os arrays do SheetJS vêm do sandbox do vm; copiá-los para este contexto
  // evita falso erro no deepStrictEqual (que compara o protótipo).
  assert.deepEqual([...livro.SheetNames], ["Aparelhos"]);
  const linhas = XLSX.utils.sheet_to_json(livro.Sheets.Aparelhos, { header: 1, defval: "" })
    .map((linha) => [...linha]);

  assert.deepEqual(linhas[0], [
    "Setor", "Modelo", "Plano Descrição", "Fabricante",
    "Situação do Equipamento", "Nº Série", "Patrimônio",
  ]);
  assert.deepEqual(linhas[1], ["SETOR A", "MULTI", "MONITOR ALFA", "ACME", "PROPRIO", "SN-0001", ""]);
  assert.deepEqual(linhas[2], ["SETOR B", "", "SUPORTE UNICO", "", "LOCADO", "", "P-22"]);
  assert.equal(linhas.length, 3);
});
