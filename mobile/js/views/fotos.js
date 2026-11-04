// Aba "Fotos": lista de setores com equipamentos não cadastrados
// fotografados, e exportação de tudo em .zip (port da ideia de
// views/inicio.js, mas pra fotos em vez de equipamentos).
import * as repositorio from "../repositorio.js";
import * as arquivos from "../arquivos.js";
import { escapeHtml } from "../utils.js";
import { caminhoFotosSetor } from "../router-caminhos.js";
import { atualizarCabecalho, mostrarAviso } from "../layout.js";

export async function render(container) {
  atualizarCabecalho();
  const setores = repositorio.fotosSetores();

  container.innerHTML = `
    <section class="bloco">
      <div class="bloco__cabecalho">
        <h1>Fotos de equipamentos não cadastrados</h1>
        <button type="button" class="botao botao--principal" id="botao-exportar-fotos"
                ${setores.length ? "" : "disabled"}>Exportar fotos</button>
      </div>
      ${!setores.length ? `
        <p class="suave">
          Nenhum aparelho fotografado ainda. Para começar, entre num setor e
          toque em “Aparelho não cadastrado”.
        </p>` : `
        <ul class="setores">
          ${setores.map((s) => `
            <li>
              <a class="setor" href="${caminhoFotosSetor(s.setor)}">
                <span class="setor__nome">${escapeHtml(s.setor)}</span>
                <span class="setor__conta">${s.total} aparelho(s)</span>
              </a>
            </li>`).join("")}
        </ul>`}
    </section>`;

  const botaoExportar = container.querySelector("#botao-exportar-fotos");
  botaoExportar?.addEventListener("click", async () => {
    botaoExportar.disabled = true;
    try {
      await arquivos.exportarFotos();
    } catch {
      mostrarAviso("Não foi possível exportar as fotos.", "erro");
    } finally {
      botaoExportar.disabled = false;
    }
  });
}
