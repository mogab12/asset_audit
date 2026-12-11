// Testes do cadastro de aparelhos fora do sistema (módulo puro, sem navegador).
// Só dados fictícios. Rode com: npm test (em mobile/)
import test from "node:test";
import assert from "node:assert/strict";
import {
  separarEquipamento, opcoesCadastro, normalizarAparelho, canonico,
  validarAparelho, linhasTabela, nomeArquivoSeguro, caminhosFotos,
} from "../js/aparelhos-fora.js";

const EQUIPAMENTOS = [
  { equipamento: "MONITOR ALFA MULTI (ACME)  TAG:T-1", modelo: "MULTI" },
  { equipamento: "MONITOR ALFA MULTI (ACME)  TAG:T-2", modelo: "MULTI" },
  { equipamento: "MONITOR ALFA PRO (BETA)  TAG:T-3", modelo: "PRO" },
  { equipamento: "MONITOR ALFA PLUS (ACME)  TAG:T-4", modelo: "PLUS" },
  { equipamento: "BOMBA BRAVO X1 (ACME)  TAG:T-5", modelo: "X1" },
  { equipamento: "CADEIRA DELTA (ZETA)  TAG:T-7", modelo: "DELTA" },
  { equipamento: "SUPORTE UNICO TAG:T-6", modelo: "UNICO" },
];

test("separar: nome com fabricante entre parênteses e TAG", () => {
  const r = separarEquipamento("MONITOR ALFA LED (ACME)  TAG:T-9 PA:100000001", "LED");
  assert.deepEqual(r, { plano: "MONITOR ALFA", modelo: "LED", fabricante: "ACME" });
});

test("separar: outro exemplo com NS no nome", () => {
  const r = separarEquipamento("BOMBA DE TESTE XR (OMRON)  TAG:BT-0001 NS:1", "XR");
  assert.deepEqual(r, { plano: "BOMBA DE TESTE", modelo: "XR", fabricante: "OMRON" });
});

test("separar: sem fabricante e com TAG", () => {
  const r = separarEquipamento("VACUOMETRO GENERICO TAG:VACUO-0001", "GENERICO");
  assert.deepEqual(r, { plano: "VACUOMETRO", modelo: "GENERICO", fabricante: "" });
});

test("separar: modelo vazio mantém o nome inteiro como plano", () => {
  const r = separarEquipamento("MONITOR ALFA MULTI (ACME)  TAG:T-1", "");
  assert.deepEqual(r, { plano: "MONITOR ALFA MULTI", modelo: "", fabricante: "ACME" });
});

test("separar: nome sem TAG", () => {
  const r = separarEquipamento("CADEIRA DE TESTE DELTA (ZETA)", "DELTA");
  assert.deepEqual(r, { plano: "CADEIRA DE TESTE", modelo: "DELTA", fabricante: "ZETA" });
});

test("separar: modelo igual ao nome dá plano vazio", () => {
  const r = separarEquipamento("UNICO (SUPORTE)  TAG:S-1", "UNICO");
  assert.deepEqual(r, { plano: "", modelo: "UNICO", fabricante: "SUPORTE" });
});

test("opções: planos e fabricantes sem duplicatas, ordenados, sem vazios", () => {
  const opcoes = opcoesCadastro(EQUIPAMENTOS);
  assert.deepEqual(opcoes.planos, ["BOMBA BRAVO", "CADEIRA", "MONITOR ALFA", "SUPORTE"]);
  assert.deepEqual(opcoes.fabricantes, ["ACME", "BETA", "ZETA"]);
  assert.ok(!opcoes.fabricantes.includes(""));
});

test("opções: fabricantes do plano aparecem primeiro", () => {
  const opcoes = opcoesCadastro(EQUIPAMENTOS);
  assert.deepEqual(opcoes.fabricantesDoPlano("CADEIRA"), ["ZETA", "ACME", "BETA"]);
  assert.deepEqual(opcoes.fabricantesDoPlano("MONITOR ALFA"), ["ACME", "BETA", "ZETA"]);
  assert.deepEqual(opcoes.fabricantesDoPlano("PLANO INEXISTENTE"), ["ACME", "BETA", "ZETA"]);
});

test("opções: modelos do par plano+fabricante primeiro, sem repetir", () => {
  const opcoes = opcoesCadastro(EQUIPAMENTOS);
  assert.deepEqual(opcoes.modelosDoFabricante("ACME", "BOMBA BRAVO"), ["X1", "MULTI", "PLUS"]);
  assert.deepEqual(opcoes.modelosDoFabricante("ACME", "MONITOR ALFA"), ["MULTI", "PLUS", "X1"]);
  assert.deepEqual(opcoes.modelosDoFabricante("ACME", "PLANO INEXISTENTE"), ["MULTI", "PLUS", "X1"]);
});

test("opções: fabricante desconhecido ou vazio dá lista vazia de modelos", () => {
  const opcoes = opcoesCadastro(EQUIPAMENTOS);
  assert.deepEqual(opcoes.modelosDoFabricante("FABRICANTE DESCONHECIDO", "MONITOR ALFA"), []);
  assert.deepEqual(opcoes.modelosDoFabricante("", "SUPORTE"), []);
});

test("validar: aceita valores da lista e grava forma canônica", () => {
  const opcoes = opcoesCadastro(EQUIPAMENTOS);
  const r = validarAparelho({
    setor: "SETOR A", plano_descricao: "monitor alfa ", fabricante: "acme",
    modelo: "multi", ns: " 123 ", patrimonio: "", tipo_posse: "PROPRIO", observacao: "",
  }, opcoes);
  assert.equal(r.ok, true);
  assert.deepEqual(r.erros, {});
  assert.equal(r.valores.plano_descricao, "MONITOR ALFA");
  assert.equal(r.valores.fabricante, "ACME");
  assert.equal(r.valores.modelo, "MULTI");
  assert.equal(r.valores.ns, "123");
});

test("validar: valor fora da lista dá erro e não passa", () => {
  const opcoes = opcoesCadastro(EQUIPAMENTOS);
  const r = validarAparelho({
    setor: "SETOR A", plano_descricao: "MONITOR XYZ", fabricante: "ACME",
    modelo: "MULTI", tipo_posse: "PROPRIO",
  }, opcoes);
  assert.equal(r.ok, false);
  assert.equal(r.erros.plano_descricao, "Escolha um item da lista.");
});

test("validar: modelo fora da lista do fabricante dá erro", () => {
  const opcoes = opcoesCadastro(EQUIPAMENTOS);
  const r = validarAparelho({
    setor: "SETOR A", plano_descricao: "MONITOR ALFA", fabricante: "BETA",
    modelo: "MULTI", tipo_posse: "PROPRIO",
  }, opcoes);
  assert.equal(r.ok, false);
  assert.equal(r.erros.modelo, "Escolha um item da lista.");
});

test("validar: na edição, valor antigo fora da lista é aceito", () => {
  const opcoes = opcoesCadastro(EQUIPAMENTOS);
  const anterior = normalizarAparelho({
    id: 5, setor: "SETOR A", plano_descricao: "ANTIGO PLANO",
    fabricante: "VELHO", modelo: "OLD", tipo_posse: "",
  });
  const dados = {
    setor: "SETOR A", plano_descricao: "ANTIGO PLANO", fabricante: "VELHO",
    modelo: "OLD", tipo_posse: "LOCADO",
  };
  assert.equal(validarAparelho(dados, opcoes, anterior).ok, true);
  assert.equal(validarAparelho(dados, opcoes, null).ok, false);
});

test("validar: fabricante livre libera o modelo (aceita modelo livre ou vazio)", () => {
  const opcoes = opcoesCadastro(EQUIPAMENTOS);
  const comModelo = validarAparelho({
    setor: "SETOR A", plano_descricao: "MONITOR ALFA", fabricante: "Marca Nova",
    fabricante_livre: true, modelo: "Modelo Novo", tipo_posse: "PROPRIO",
  }, opcoes);
  assert.equal(comModelo.ok, true);
  assert.equal(comModelo.valores.fabricante, "Marca Nova");
  assert.equal(comModelo.valores.modelo, "Modelo Novo");

  const semModelo = validarAparelho({
    setor: "SETOR A", plano_descricao: "MONITOR ALFA", fabricante: "",
    fabricante_livre: true, modelo: "", tipo_posse: "EMPRESTADO",
  }, opcoes);
  assert.equal(semModelo.ok, true);
  assert.equal(semModelo.valores.fabricante, "");
  assert.equal(semModelo.valores.modelo, "");
});

test("validar: só modelo livre libera o modelo", () => {
  const opcoes = opcoesCadastro(EQUIPAMENTOS);
  const r = validarAparelho({
    setor: "SETOR A", plano_descricao: "MONITOR ALFA", fabricante: "ACME",
    modelo: "Outro Modelo", modelo_livre: true, tipo_posse: "COMODATO",
  }, opcoes);
  assert.equal(r.ok, true);
  assert.equal(r.valores.modelo, "Outro Modelo");
});

test("validar: tipo de posse inválido ou vazio dá erro", () => {
  const opcoes = opcoesCadastro(EQUIPAMENTOS);
  const base = { setor: "SETOR A", plano_descricao: "MONITOR ALFA", fabricante: "ACME", modelo: "MULTI" };
  assert.equal(validarAparelho({ ...base, tipo_posse: "ALUGADO" }, opcoes).erros.tipo_posse,
    "Escolha o tipo de posse.");
  assert.equal(validarAparelho({ ...base, tipo_posse: "" }, opcoes).erros.tipo_posse,
    "Escolha o tipo de posse.");
});

test("validar: plano vazio dá 'Obrigatório.'", () => {
  const opcoes = opcoesCadastro(EQUIPAMENTOS);
  const r = validarAparelho({
    setor: "SETOR A", plano_descricao: "  ", fabricante: "ACME",
    modelo: "MULTI", tipo_posse: "PROPRIO",
  }, opcoes);
  assert.equal(r.ok, false);
  assert.equal(r.erros.plano_descricao, "Obrigatório.");
});

test("validar: setor vazio dá erro", () => {
  const opcoes = opcoesCadastro(EQUIPAMENTOS);
  const r = validarAparelho({
    setor: "", plano_descricao: "MONITOR ALFA", fabricante: "ACME",
    modelo: "MULTI", tipo_posse: "PROPRIO",
  }, opcoes);
  assert.equal(r.erros.setor, "Obrigatório.");
});

test("canônico: ignora maiúsculas e espaços nas pontas", () => {
  assert.equal(canonico("  acme ", ["ACME", "BETA"]), "ACME");
  assert.equal(canonico("GAMA", ["ACME", "BETA"]), null);
  assert.equal(canonico("", ["ACME"]), null);
});

test("normalizar registro antigo (com nome, sem campos novos)", () => {
  const antigo = { id: 3, setor: "S", nome: "Monitor", observacao: "", fotos: [] };
  const r = normalizarAparelho(antigo);
  assert.equal(r.id, 3);
  assert.equal(r.setor, "S");
  assert.equal(r.plano_descricao, "Monitor");
  assert.equal(r.fabricante, "");
  assert.equal(r.modelo, "");
  assert.equal(r.ns, "");
  assert.equal(r.patrimonio, "");
  assert.equal(r.tipo_posse, "");
  assert.equal(r.observacao, "");
  assert.deepEqual(r.fotos, []);
  assert.equal("nome" in antigo, true, "não deve mutar o registro original");
  assert.equal("plano_descricao" in antigo, false);
});

test("linhasTabela: cabeçalho exato e ordem das colunas", () => {
  const linhas = linhasTabela([
    { id: 1, setor: "SETOR B", plano_descricao: "SUPORTE", fabricante: "", modelo: "", tipo_posse: "LOCADO", ns: "", patrimonio: "P1" },
    { id: 2, setor: "SETOR A", plano_descricao: "MONITOR ALFA", fabricante: "ACME", modelo: "MULTI", tipo_posse: "PROPRIO", ns: "SN1", patrimonio: "" },
  ]);
  assert.deepEqual(linhas[0], [
    "Setor", "Modelo", "Plano Descrição", "Fabricante", "Situação do Equipamento", "Nº Série", "Patrimônio",
  ]);
  assert.deepEqual(linhas[1], ["SETOR A", "MULTI", "MONITOR ALFA", "ACME", "PROPRIO", "SN1", ""]);
  assert.deepEqual(linhas[2], ["SETOR B", "", "SUPORTE", "", "LOCADO", "", "P1"]);
  assert.equal(linhas.length, 3);
});

test("nomeArquivoSeguro: troca caracteres proibidos e trata vazio", () => {
  assert.equal(nomeArquivoSeguro("a/b\\c:d*e?f\"g<h>i|j"), "a_b_c_d_e_f_g_h_i_j");
  assert.equal(nomeArquivoSeguro("   "), "Sem nome");
  assert.equal(nomeArquivoSeguro(""), "Sem nome");
});

test("caminhosFotos: NS, patrimônio, SEM-ID, SEM-FABRICANTE, colisão e caractere inválido", () => {
  const aparelhos = [
    { id: 1, setor: "S", plano_descricao: "MONITOR", fabricante: "ACME", ns: "SN1", patrimonio: "P1",
      fotos: [{ id: 1, blob: null }, { id: 2, blob: null }] },
    { id: 2, setor: "S", plano_descricao: "MONITOR", fabricante: "", ns: "", patrimonio: "P9",
      fotos: [{ id: 3, blob: null }] },
    { id: 7, setor: "S", plano_descricao: "MONITOR", fabricante: "BETA", ns: "", patrimonio: "",
      fotos: [{ id: 4, blob: null }] },
    { id: 9, setor: "S", plano_descricao: "MONITOR", fabricante: "ACME", ns: "sn1", patrimonio: "",
      fotos: [{ id: 5, blob: null }] },
    { id: 5, setor: "S", plano_descricao: "MONITOR", fabricante: "ACME", ns: "SN5", patrimonio: "",
      fotos: [] },
    { id: 6, setor: "S", plano_descricao: "TUBO/ EXTRA", fabricante: "A/B", ns: "X:1", patrimonio: "",
      fotos: [{ id: 6, blob: null }] },
  ];
  const caminhos = caminhosFotos(aparelhos).map((c) => c.caminho);
  assert.deepEqual(caminhos, [
    "MONITOR/ACME_SN1_1.jpg",
    "MONITOR/ACME_SN1_2.jpg",
    "MONITOR/SEM-FABRICANTE_P9_1.jpg",
    "MONITOR/BETA_SEM-ID-7_1.jpg",
    "MONITOR/ACME_sn1-9_1.jpg",
    "TUBO_ EXTRA/A_B_X_1_1.jpg",
  ]);
});

test("caminhosFotos: devolve a própria foto e ignora aparelho sem fotos", () => {
  const foto = { id: 1, blob: null };
  const r = caminhosFotos([{ id: 1, setor: "S", plano_descricao: "X", fabricante: "F", ns: "N", fotos: [foto] }]);
  assert.equal(r.length, 1);
  assert.equal(r[0].foto, foto);
  assert.deepEqual(caminhosFotos([{ id: 2, setor: "S", plano_descricao: "X", fotos: [] }]), []);
});
