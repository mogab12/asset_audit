// Lista de aparelhos fora do sistema fotografados dentro de um setor.
import * as repositorio from "../repositorio.js";
import { escapeHtml } from "../utils.js";
import { caminhoFotos, caminhoFotosAparelho } from "../router-caminhos.js";
import { aoSairDaRota } from "../router.js";
import { atualizarCabecalho } from "../layout.js";

export async function render(container, { params }) {
  atualizarCabecalho();
  const setor = params.setor;
  const aparelhos = repositorio.aparelhosDoSetor(setor);
  const urlsCriadas = [];

  function cartao(aparelho) {
    const foto = aparelho.fotos[0];
    let miniatura = '<span class="cartao-aparelho__miniatura cartao-aparelho__miniatura--vazia"></span>';
    if (foto) {
      const url = URL.createObjectURL(foto.blob);
      urlsCriadas.push(url);
      miniatura = `<img class="cartao-aparelho__miniatura" src="${url}" alt="">`;
    }
    const modeloFabricante = [aparelho.fabricante, aparelho.modelo].filter(Boolean).join(" · ");
    const identificacao = aparelho.ns ? `NS: ${aparelho.ns}` : (aparelho.patrimonio ? `Patrimônio: ${aparelho.patrimonio}` : "");
    return `
      <a class="cartao-aparelho" href="${caminhoFotosAparelho(setor, aparelho.id)}">
        ${miniatura}
        <span class="cartao-aparelho__nome">${escapeHtml(aparelho.plano_descricao)}</span>
        ${modeloFabricante ? `<span class="cartao-aparelho__detalhe">${escapeHtml(modeloFabricante)}</span>` : ""}
        ${identificacao ? `<span class="cartao-aparelho__detalhe">${escapeHtml(identificacao)}</span>` : ""}
        <span class="cartao-aparelho__conta">${aparelho.fotos.length} foto(s)</span>
      </a>`;
  }

  container.innerHTML = `
    <a class="voltar" href="${caminhoFotos()}">Fotos</a>

    <header class="cabecalho-setor__linha">
      <h1>${escapeHtml(setor)}</h1>
      <a class="botao botao--principal" href="${caminhoFotosAparelho(setor, "novo")}">+ Novo aparelho</a>
    </header>

    ${!aparelhos.length
      ? '<p class="suave">Nenhum aparelho fotografado neste setor ainda.</p>'
      : `<div class="lista-aparelhos">${aparelhos.map(cartao).join("")}</div>`}
  `;

  aoSairDaRota(() => urlsCriadas.forEach((u) => URL.revokeObjectURL(u)));
}
