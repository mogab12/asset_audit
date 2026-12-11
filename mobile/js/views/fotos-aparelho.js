// Cadastro de um aparelho fora do sistema: setor, plano, fabricante e modelo
// escolhidos das listas dos equipamentos importados, nº de série, patrimônio,
// tipo de posse e observação. Também tem as fotos. Mesma tela serve pra criar
// (id === "novo") e pra editar/anexar mais fotos depois.
import * as repositorio from "../repositorio.js";
import { comprimirImagem } from "../imagem.js";
import { escapeHtml, texto } from "../utils.js";
import { TIPOS_POSSE } from "../config.js";
import { canonico, validarAparelho } from "../aparelhos-fora.js";
import { caminhoFotosSetor } from "../router-caminhos.js";
import { navegarPara, aoSairDaRota } from "../router.js";
import { atualizarCabecalho, mostrarAviso } from "../layout.js";

export async function render(container, { params }) {
  atualizarCabecalho();
  const setor = params.setor;
  const criando = params.id === "novo";
  const aparelhoId = criando ? null : Number(params.id);
  const aparelhoInicial = criando ? null : repositorio.aparelho(aparelhoId);

  if (!criando && !aparelhoInicial) {
    container.innerHTML = `
      <a class="voltar" href="${caminhoFotosSetor(setor)}">${escapeHtml(setor)}</a>
      <p class="suave">Aparelho não encontrado.</p>`;
    return;
  }

  const opcoes = repositorio.opcoesCadastroAparelho();
  const a = aparelhoInicial || {};
  const setorAtual = a.setor || setor;
  const setores = [...new Set([
    ...repositorio.nomesSetores(),
    ...repositorio.setoresDeAparelhos(),
    setor,
    setorAtual,
  ].map(texto).filter(Boolean))].sort((x, y) => x.localeCompare(y, "pt-BR"));
  const marcas = marcasIniciais(aparelhoInicial, opcoes);
  const semPlanos = opcoes.planos.length === 0;

  let urlsAtuais = [];
  function revogarUrls() {
    urlsAtuais.forEach((u) => URL.revokeObjectURL(u));
    urlsAtuais = [];
  }

  function htmlGrade(aparelhoAtual) {
    if (!aparelhoAtual || !aparelhoAtual.fotos.length) {
      return '<p class="suave">Nenhuma foto ainda.</p>';
    }
    return `<div class="grade-fotos">${aparelhoAtual.fotos.map((foto) => {
      const url = URL.createObjectURL(foto.blob);
      urlsAtuais.push(url);
      return `
        <div class="grade-fotos__item">
          <img src="${url}" alt="">
          <button type="button" class="botao botao--perigo botao--pequeno" data-excluir-foto="${foto.id}">Excluir</button>
        </div>`;
    }).join("")}</div>`;
  }

  function atualizarGrade() {
    revogarUrls();
    const gradeContainer = container.querySelector("#grade-fotos-container");
    if (gradeContainer) gradeContainer.innerHTML = htmlGrade(repositorio.aparelho(aparelhoId));
  }

  container.innerHTML = `
    <a class="voltar" href="${caminhoFotosSetor(setor)}">${escapeHtml(setor)}</a>

    <h1>${criando ? "Novo aparelho" : "Editar aparelho"}</h1>

    <form class="formulario" id="form-aparelho">
      ${semPlanos ? `
        <p class="dica dica--ambar">Nenhum equipamento importado. Importe a planilha de auditoria em Planilhas para escolher o nome.</p>` : ""}

      <div class="campo">
        <label for="setor">Setor</label>
        <select id="setor" name="setor">
          ${setores.map((s) => `<option value="${escapeHtml(s)}" ${s === setorAtual ? "selected" : ""}>${escapeHtml(s)}</option>`).join("")}
        </select>
        <p class="dica dica--erro" data-erro="setor" hidden></p>
      </div>

      <div class="campo">
        <label for="plano_descricao">Plano descrição (nome do equipamento)</label>
        <input id="plano_descricao" name="plano_descricao" list="lista-planos" autocomplete="off"
               value="${escapeHtml(a.plano_descricao)}" placeholder="Digite para buscar">
        <datalist id="lista-planos">
          ${opcoes.planos.map((p) => `<option value="${escapeHtml(p)}"></option>`).join("")}
        </datalist>
        <p class="dica dica--erro" data-erro="plano_descricao" hidden></p>
      </div>

      <div class="campo">
        <label for="fabricante">Fabricante</label>
        <input id="fabricante" name="fabricante" list="lista-fabricantes" autocomplete="off"
               value="${escapeHtml(a.fabricante)}" placeholder="Digite para buscar">
        <datalist id="lista-fabricantes"></datalist>
        <label class="caixinha">
          <input type="checkbox" id="fabricante-livre" ${marcas.fabricanteLivre ? "checked" : ""}>
          <span>Fabricante não encontrado</span>
        </label>
        <p class="dica dica--erro" data-erro="fabricante" hidden></p>
      </div>

      <div class="campo">
        <label for="modelo">Modelo</label>
        <input id="modelo" name="modelo" list="lista-modelos" autocomplete="off"
               value="${escapeHtml(a.modelo)}" placeholder="Digite para buscar">
        <datalist id="lista-modelos"></datalist>
        <label class="caixinha">
          <input type="checkbox" id="modelo-livre" ${marcas.modeloLivre ? "checked" : ""} ${marcas.fabricanteLivre ? "disabled" : ""}>
          <span>Modelo não encontrado</span>
        </label>
        <p class="dica dica--erro" data-erro="modelo" hidden></p>
      </div>

      <div class="campo">
        <label for="ns">Nº de série</label>
        <input id="ns" name="ns" autocomplete="off" value="${escapeHtml(a.ns)}">
      </div>

      <div class="campo">
        <label for="patrimonio">Patrimônio</label>
        <input id="patrimonio" name="patrimonio" autocomplete="off" value="${escapeHtml(a.patrimonio)}">
      </div>

      <fieldset class="campo">
        <legend>Tipo de posse</legend>
        <div class="opcoes">
          ${Object.entries(TIPOS_POSSE).map(([valor, rotulo], indice) => `
            <label class="opcao opcao--${indice + 1}">
              <input type="radio" name="tipo_posse" value="${escapeHtml(valor)}" ${valor === a.tipo_posse ? "checked" : ""}>
              <span>${escapeHtml(rotulo)}</span>
            </label>`).join("")}
        </div>
        <p class="dica dica--erro" data-erro="tipo_posse" hidden></p>
      </fieldset>

      <div class="campo">
        <label for="observacao">Observação (opcional)</label>
        <textarea id="observacao" name="observacao" rows="2"
                  placeholder="Ex.: achado no corredor perto da sala 3">${escapeHtml(a.observacao)}</textarea>
      </div>

      <div class="acoes">
        <button type="submit" class="botao botao--principal" ${semPlanos ? "disabled" : ""}>${criando ? "Criar aparelho" : "Salvar alterações"}</button>
      </div>
    </form>

    ${!criando ? `
      <section class="bloco">
        <h2>Fotos</h2>
        <p class="dica">Fotografe todas as informações que o aparelho tiver: plaqueta de identificação, nº de série, modelo e fabricante.</p>
        <input type="file" accept="image/*" capture="environment" id="input-foto" hidden>
        <button type="button" class="botao" id="botao-tirar-foto">Tirar foto</button>
        <div id="grade-fotos-container">${htmlGrade(aparelhoInicial)}</div>
      </section>

      <form id="form-excluir-aparelho" class="desfazer">
        <button type="submit" class="botao botao--discreto">Excluir aparelho</button>
      </form>` : ""}
  `;

  aoSairDaRota(revogarUrls);
  ligarComportamentos(container, {
    opcoes, setor, criando, aparelhoId, atualizarGrade, marcas,
    estado: { anterior: aparelhoInicial, setor: setorAtual },
  });
}

// Marca "não encontrado" ao abrir um aparelho já salvo, se o valor não está nas listas.
// Registro antigo (só plano, sem fabricante nem tipo de posse) não marca nada.
function marcasIniciais(aparelho, opcoes) {
  if (!aparelho) return { fabricanteLivre: false, modeloLivre: false, modeloLivreProprio: false };

  const plano = texto(aparelho.plano_descricao);
  const fabricante = texto(aparelho.fabricante);
  const modelo = texto(aparelho.modelo);

  let fabricanteLivre;
  if (fabricante) {
    fabricanteLivre = canonico(fabricante, opcoes.fabricantes) === null;
  } else {
    fabricanteLivre = plano !== "" && texto(aparelho.tipo_posse) !== "";
  }

  const fabCanonico = canonico(fabricante, opcoes.fabricantes) ?? "";
  const planoCanonico = canonico(plano, opcoes.planos) ?? plano;
  const modeloLivreProprio = modelo !== "" &&
    canonico(modelo, opcoes.modelosDoFabricante(fabCanonico, planoCanonico)) === null;

  return {
    fabricanteLivre,
    modeloLivre: modeloLivreProprio || fabricanteLivre,
    modeloLivreProprio,
  };
}

function ligarComportamentos(container, { opcoes, setor, criando, aparelhoId, atualizarGrade, marcas, estado }) {
  const form = container.querySelector("#form-aparelho");
  const campoSetor = form.querySelector("#setor");
  const campoPlano = form.querySelector("#plano_descricao");
  const campoFab = form.querySelector("#fabricante");
  const caixaFab = form.querySelector("#fabricante-livre");
  const listaFab = form.querySelector("#lista-fabricantes");
  const campoMod = form.querySelector("#modelo");
  const caixaMod = form.querySelector("#modelo-livre");
  const listaMod = form.querySelector("#lista-modelos");
  let modeloAntesDoFabricante = marcas.modeloLivreProprio;

  const preencherLista = (lista, valores) => {
    lista.innerHTML = valores.map((v) => `<option value="${escapeHtml(v)}"></option>`).join("");
  };

  const planoEscolhido = () => canonico(campoPlano.value, opcoes.planos) ?? "";
  const fabricanteEscolhido = () => canonico(campoFab.value, opcoes.fabricantes) ?? "";

  function atualizarListas() {
    const plano = planoEscolhido();
    preencherLista(listaFab, opcoes.fabricantesDoPlano(plano));
    preencherLista(listaMod, caixaFab.checked ? [] : opcoes.modelosDoFabricante(fabricanteEscolhido(), plano));
  }

  // Caixinha do fabricante marcada: fabricante e modelo viram texto livre.
  function aplicarCaixinhas() {
    if (caixaFab.checked) {
      caixaMod.checked = true;
      caixaMod.disabled = true;
      campoFab.removeAttribute("list");
      campoFab.placeholder = "Digite o fabricante";
    } else {
      caixaMod.disabled = false;
      campoFab.setAttribute("list", "lista-fabricantes");
      campoFab.placeholder = "Digite para buscar";
    }
    if (caixaMod.checked) {
      campoMod.removeAttribute("list");
      campoMod.placeholder = "Digite o modelo";
    } else {
      campoMod.setAttribute("list", "lista-modelos");
      campoMod.placeholder = "Digite para buscar";
    }
  }

  caixaFab.addEventListener("change", () => {
    if (caixaFab.checked) modeloAntesDoFabricante = caixaMod.checked;
    else caixaMod.checked = modeloAntesDoFabricante;
    aplicarCaixinhas();
    atualizarListas();
  });

  caixaMod.addEventListener("change", aplicarCaixinhas);

  for (const evento of ["input", "change"]) {
    campoPlano.addEventListener(evento, atualizarListas);
    campoFab.addEventListener(evento, atualizarListas);
  }

  atualizarListas();
  aplicarCaixinhas();

  function limparErros() {
    form.querySelectorAll("[data-erro]").forEach((p) => {
      p.textContent = "";
      p.hidden = true;
    });
  }

  function mostrarErros(erros) {
    for (const [chave, mensagem] of Object.entries(erros)) {
      const p = form.querySelector(`[data-erro="${chave}"]`);
      if (p) {
        p.textContent = mensagem;
        p.hidden = false;
      }
    }
  }

  function lerDados() {
    return {
      setor: campoSetor.value,
      plano_descricao: campoPlano.value,
      fabricante: campoFab.value,
      fabricante_livre: caixaFab.checked,
      modelo: campoMod.value,
      modelo_livre: caixaMod.checked,
      ns: form.querySelector("#ns").value,
      patrimonio: form.querySelector("#patrimonio").value,
      tipo_posse: form.querySelector("input[name=tipo_posse]:checked")?.value || "",
      observacao: form.querySelector("#observacao").value,
    };
  }

  form.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    if (opcoes.planos.length === 0) return;
    limparErros();

    const resultado = validarAparelho(lerDados(), opcoes, estado.anterior);
    if (!resultado.ok) {
      mostrarErros(resultado.erros);
      mostrarAviso("Corrija os campos marcados.", "erro");
      return;
    }

    const valores = resultado.valores;
    if (criando) {
      const novoAparelho = await repositorio.salvarAparelho(valores);
      navegarPara(`/fotos/${valores.setor}/${novoAparelho.id}`);
      return;
    }
    await repositorio.atualizarAparelho(aparelhoId, valores);
    if (valores.setor !== estado.setor) {
      navegarPara(`/fotos/${valores.setor}/${aparelhoId}`);
      return;
    }
    estado.anterior = repositorio.aparelho(aparelhoId);
    mostrarAviso("Alterações salvas.", "ok");
  });

  if (criando) return;

  const botaoTirarFoto = container.querySelector("#botao-tirar-foto");
  const inputFoto = container.querySelector("#input-foto");
  botaoTirarFoto?.addEventListener("click", () => inputFoto.click());
  inputFoto?.addEventListener("change", async () => {
    const arquivo = inputFoto.files[0];
    inputFoto.value = "";
    if (!arquivo) return;
    botaoTirarFoto.disabled = true;
    try {
      const blob = await comprimirImagem(arquivo);
      await repositorio.adicionarFoto(aparelhoId, blob);
      atualizarGrade();
    } catch {
      mostrarAviso("Não foi possível salvar a foto.", "erro");
    } finally {
      botaoTirarFoto.disabled = false;
    }
  });

  container.querySelector("#grade-fotos-container")?.addEventListener("click", async (evento) => {
    const botao = evento.target.closest("[data-excluir-foto]");
    if (!botao) return;
    await repositorio.removerFoto(aparelhoId, Number(botao.dataset.excluirFoto));
    atualizarGrade();
  });

  const formExcluir = container.querySelector("#form-excluir-aparelho");
  formExcluir?.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    if (!window.confirm("Excluir este aparelho e todas as suas fotos?")) return;
    await repositorio.removerAparelho(aparelhoId);
    navegarPara(`/fotos/${setor}`);
  });
}
