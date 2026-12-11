// Aba "Fotos": setores com aparelhos fora do sistema fotografados e
// exportação de tudo em .zip.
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
        <h1>Aparelhos fora do sistema</h1>
        <div class="acoes">
          <button type="button" class="botao" id="botao-exportar-tabela"
                  ${setores.length ? "" : "disabled"}>Exportar tabela</button>
          <button type="button" class="botao botao--principal" id="botao-exportar-fotos"
                  ${setores.length ? "" : "disabled"}>Exportar fotos</button>
        </div>
      </div>
      ${setores.length ? '<p class="dica">A tabela e as fotos são exportadas em arquivos separados.</p>' : ""}
      ${!setores.length ? `
        <p class="suave">
          Nenhum aparelho fotografado ainda. Para começar, entre num setor e
          toque em “Aparelho fora do sistema”.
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

  ligarExportacao(container.querySelector("#botao-exportar-tabela"),
    () => arquivos.exportarTabelaAparelhos(), "Não foi possível exportar a tabela.");
  ligarExportacao(container.querySelector("#botao-exportar-fotos"),
    () => arquivos.exportarFotos(), "Não foi possível exportar as fotos.");
}

function ligarExportacao(botao, exportar, mensagemErro) {
  botao?.addEventListener("click", async () => {
    botao.disabled = true;
    try {
      await exportar();
    } catch {
      mostrarAviso(mensagemErro, "erro");
    } finally {
      botao.disabled = false;
    }
  });
}
