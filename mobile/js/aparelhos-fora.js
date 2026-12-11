// Lógica pura do cadastro de aparelhos fora do sistema: listas vindas dos
// equipamentos importados, validação do formulário, tabela e nomes de fotos.
// Sem DOM, sem IndexedDB, sem window: testável em Node.
import { texto, nomeCurto } from "./utils.js";
import { TIPOS_POSSE, COLUNAS_TABELA_APARELHOS } from "./config.js";

const ordenar = (lista) => [...lista].sort((a, b) => a.localeCompare(b, "pt-BR"));
const unicos = (lista) => ordenar([...new Set(lista.map(texto).filter(Boolean))]);

// 'FOCO LED (MIKATOS)  TAG:...' + modelo 'LED' -> { plano: 'FOCO', modelo: 'LED', fabricante: 'MIKATOS' }
export function separarEquipamento(equipamento, modelo) {
  const base = nomeCurto(equipamento);
  const m = base.match(/^(.*)\(([^()]*)\)\s*$/);
  let fabricante = "";
  let pre = base;
  if (m) {
    fabricante = m[2].trim();
    pre = m[1].trim();
  }

  const mod = texto(modelo);
  let plano = pre;
  if (mod && pre.toUpperCase().endsWith(" " + mod.toUpperCase())) {
    plano = pre.slice(0, pre.length - mod.length).trim();
  } else if (mod && pre.toUpperCase() === mod.toUpperCase()) {
    plano = "";
  }
  return { plano, modelo: mod, fabricante };
}

// Listas de escolha para o formulário, a partir dos equipamentos importados.
// Cada item tem `equipamento` e `modelo` (como na base do Effort).
export function opcoesCadastro(equipamentos) {
  const pares = (equipamentos || []).map((e) => separarEquipamento(e.equipamento, e.modelo));
  const planos = unicos(pares.map((p) => p.plano));
  const fabricantes = unicos(pares.map((p) => p.fabricante));

  return {
    planos,
    fabricantes,

    // Fabricantes já vistos com esse plano primeiro, depois os demais.
    fabricantesDoPlano(plano) {
      const p = texto(plano);
      const doPlano = unicos(pares.filter((x) => x.plano === p).map((x) => x.fabricante));
      return [...doPlano, ...fabricantes.filter((f) => !doPlano.includes(f))];
    },

    // Modelos desse fabricante com esse plano primeiro, depois os demais do fabricante.
    modelosDoFabricante(fabricante, plano) {
      const f = texto(fabricante);
      if (!fabricantes.includes(f)) return [];
      const p = texto(plano);
      const doFabricante = pares.filter((x) => x.fabricante === f);
      const doPar = unicos(doFabricante.filter((x) => x.plano === p).map((x) => x.modelo));
      const demais = unicos(doFabricante.map((x) => x.modelo)).filter((m) => !doPar.includes(m));
      return [...doPar, ...demais];
    },
  };
}

// Registro antigo (com `nome`, sem os campos novos) vira o formato atual.
// Não altera `r`.
export function normalizarAparelho(r) {
  return {
    id: r.id,
    setor: texto(r.setor),
    plano_descricao: texto(r.plano_descricao || r.nome),
    fabricante: texto(r.fabricante),
    modelo: texto(r.modelo),
    ns: texto(r.ns),
    patrimonio: texto(r.patrimonio),
    tipo_posse: texto(r.tipo_posse),
    observacao: texto(r.observacao),
    criadoEm: texto(r.criadoEm),
    fotos: r.fotos || [],
  };
}

// Item da lista igual a `valor` (sem diferenciar maiúsculas nem espaços nas pontas).
export function canonico(valor, lista) {
  const alvo = texto(valor).toUpperCase();
  if (!alvo) return null;
  return lista.find((item) => texto(item).toUpperCase() === alvo) ?? null;
}

// Campo escolhido de uma lista. No aparelho antigo, aceita o valor já gravado.
function escolhido(valor, lista, antigo) {
  const t = texto(valor);
  if (!t) return { valor: "", erro: "Obrigatório." };
  const achado = canonico(t, lista);
  if (achado !== null) return { valor: achado };
  if (texto(antigo) && t === texto(antigo)) return { valor: t };
  return { valor: t, erro: "Escolha um item da lista." };
}

export function validarAparelho(dados, opcoes, anterior = null) {
  const erros = {};
  const valores = {};

  valores.setor = texto(dados.setor);
  if (!valores.setor) erros.setor = "Obrigatório.";

  const plano = escolhido(dados.plano_descricao, opcoes.planos, anterior?.plano_descricao);
  valores.plano_descricao = plano.valor;
  if (plano.erro) erros.plano_descricao = plano.erro;

  const fabricanteLivre = dados.fabricante_livre === true;
  if (fabricanteLivre) {
    valores.fabricante = texto(dados.fabricante);
  } else {
    const fab = escolhido(dados.fabricante, opcoes.fabricantes, anterior?.fabricante);
    valores.fabricante = fab.valor;
    if (fab.erro) erros.fabricante = fab.erro;
  }

  const modeloLivre = fabricanteLivre || dados.modelo_livre === true;
  if (modeloLivre) {
    valores.modelo = texto(dados.modelo);
  } else {
    const modelos = opcoes.modelosDoFabricante(valores.fabricante, valores.plano_descricao);
    const mod = escolhido(dados.modelo, modelos, anterior?.modelo);
    valores.modelo = mod.valor;
    if (mod.erro) erros.modelo = mod.erro;
  }

  valores.tipo_posse = texto(dados.tipo_posse);
  if (!Object.keys(TIPOS_POSSE).includes(valores.tipo_posse)) {
    erros.tipo_posse = "Escolha o tipo de posse.";
  }

  valores.ns = texto(dados.ns);
  valores.patrimonio = texto(dados.patrimonio);
  valores.observacao = texto(dados.observacao);

  return { ok: Object.keys(erros).length === 0, erros, valores };
}

// Primeira linha: cabeçalho. Depois, uma linha por aparelho, por setor e plano.
export function linhasTabela(aparelhos) {
  const normalizados = (aparelhos || []).map(normalizarAparelho).sort((a, b) =>
    a.setor.localeCompare(b.setor, "pt-BR") ||
    a.plano_descricao.localeCompare(b.plano_descricao, "pt-BR"));
  return [
    [...COLUNAS_TABELA_APARELHOS],
    ...normalizados.map((a) => [
      a.setor, a.modelo, a.plano_descricao, a.fabricante, a.tipo_posse, a.ns, a.patrimonio,
    ]),
  ];
}

// Troca caracteres proibidos em nomes de arquivo/pasta por "_".
export function nomeArquivoSeguro(nome) {
  return String(nome).replace(/[\\/:*?"<>|]/g, "_").trim() || "Sem nome";
}

// Caminhos dentro do zip de fotos: PLANO/FABRICANTE_IDENTIFICADOR_n.jpg.
// Aparelho sem fotos não gera nenhuma entrada.
export function caminhosFotos(aparelhos) {
  const normalizados = (aparelhos || []).map(normalizarAparelho).sort((a, b) =>
    a.plano_descricao.localeCompare(b.plano_descricao, "pt-BR") || a.id - b.id);

  const donoDaChave = new Map();
  const saida = [];
  for (const a of normalizados) {
    if (!a.fotos.length) continue;
    const pasta = nomeArquivoSeguro(a.plano_descricao);
    const fab = nomeArquivoSeguro(a.fabricante || "SEM-FABRICANTE");
    let ident = nomeArquivoSeguro(a.ns || a.patrimonio || "SEM-ID-" + a.id);

    const chave = `${pasta}/${fab}_${ident}`.toUpperCase();
    if (donoDaChave.has(chave) && donoDaChave.get(chave) !== a.id) {
      ident = ident + "-" + a.id;
    } else {
      donoDaChave.set(chave, a.id);
    }

    a.fotos.forEach((foto, i) => {
      saida.push({ caminho: `${pasta}/${fab}_${ident}_${i + 1}.jpg`, foto });
    });
  }
  return saida;
}
