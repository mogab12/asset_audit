// Cadastro de um aparelho fora do sistema: nome genérico, observação
// opcional e as fotos (plaqueta, nº de série, modelo, fabricante). Mesma
// tela serve pra criar (id === "novo") e pra editar/anexar mais fotos depois.
import * as repositorio from "../repositorio.js";
import { comprimirImagem } from "../imagem.js";
import { escapeHtml } from "../utils.js";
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
      <div class="campo">
        <label for="nome">Nome genérico</label>
        <input id="nome" name="nome" required value="${escapeHtml(aparelhoInicial?.nome || "")}"
               placeholder="Ex.: Monitor multiparâmetro">
      </div>
      <div class="campo">
        <label for="observacao">Observação (opcional)</label>
        <textarea id="observacao" name="observacao" rows="2"
                  placeholder="Ex.: achado no corredor perto da sala 3">${escapeHtml(aparelhoInicial?.observacao || "")}</textarea>
      </div>
      <div class="acoes">
        <button type="submit" class="botao botao--principal">${criando ? "Criar aparelho" : "Salvar alterações"}</button>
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
  ligarComportamentos(container, { setor, criando, aparelhoId, atualizarGrade });
}

function ligarComportamentos(container, { setor, criando, aparelhoId, atualizarGrade }) {
  const form = container.querySelector("#form-aparelho");
  form.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    const dados = new FormData(form);
    const nome = (dados.get("nome") || "").trim();
    const observacao = (dados.get("observacao") || "").trim();
    if (!nome) return;

    if (criando) {
      const novoAparelho = await repositorio.salvarAparelho({ setor, nome, observacao });
      navegarPara(`/fotos/${setor}/${novoAparelho.id}`);
      return;
    }
    await repositorio.atualizarAparelho(aparelhoId, { nome, observacao });
    mostrarAviso("Alterações salvas.", "ok");
  });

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
