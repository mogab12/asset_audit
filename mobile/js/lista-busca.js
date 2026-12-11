// Lista de sugestões própria, no lugar do <datalist>: no Android o datalist abre
// o seletor nativo do sistema (em modo escuro, fora do visual do app). Aqui tudo
// é HTML do próprio app. Filtra sem acento e sem diferença de maiúsculas.
import { escapeHtml, semAcentos } from "./utils.js";

let sequencia = 0;

const normalizar = (valor) => semAcentos(valor).toLowerCase();

// Devolve as opções (na ordem original) que contêm TODAS as palavras da consulta.
// Consulta vazia devolve as primeiras `limite` opções.
export function filtrarOpcoes(opcoes, consulta, limite = 60) {
  const palavras = normalizar(consulta).split(/\s+/).filter(Boolean);
  const encontradas = [];
  for (const opcao of opcoes) {
    if (encontradas.length >= limite) break;
    const alvo = normalizar(opcao);
    if (palavras.every((palavra) => alvo.includes(palavra))) encontradas.push(opcao);
  }
  return encontradas;
}

// Liga uma lista de sugestões a um <input>. `opcoes` é uma função que devolve o
// array atual (ele muda conforme o plano/fabricante escolhidos).
export function ligarListaBusca(input, { opcoes, aoEscolher } = {}) {
  const id = `lista-busca-${++sequencia}`;

  const campo = document.createElement("div");
  campo.className = "lista-busca__campo";
  input.before(campo);
  campo.append(input);

  const ul = document.createElement("ul");
  ul.className = "lista-busca";
  ul.id = id;
  ul.setAttribute("role", "listbox");
  ul.hidden = true;
  campo.append(ul);

  input.setAttribute("autocomplete", "off");
  input.setAttribute("role", "combobox");
  input.setAttribute("aria-autocomplete", "list");
  input.setAttribute("aria-controls", id);
  input.setAttribute("aria-expanded", "false");

  let desativado = false;
  let aberta = false;
  let indice = -1;

  const itens = () => [...ul.querySelectorAll('[role="option"]')];

  function renderizar() {
    const encontradas = filtrarOpcoes(opcoes(), input.value);
    ul.innerHTML = encontradas.length
      ? encontradas.map((valor, i) => `<li role="option" id="${id}-${i}" class="lista-busca__item" data-valor="${escapeHtml(valor)}" aria-selected="false">${escapeHtml(valor)}</li>`).join("")
      : '<li class="lista-busca__vazio">Nenhum item encontrado</li>';
    indice = -1;
    input.removeAttribute("aria-activedescendant");
  }

  function marcar(novoIndice) {
    const lista = itens();
    indice = lista.length ? Math.min(Math.max(novoIndice, 0), lista.length - 1) : -1;
    lista.forEach((li, i) => {
      const ativo = i === indice;
      li.classList.toggle("lista-busca__item--ativo", ativo);
      li.setAttribute("aria-selected", String(ativo));
    });
    if (indice >= 0) {
      lista[indice].scrollIntoView({ block: "nearest" });
      input.setAttribute("aria-activedescendant", lista[indice].id);
    } else {
      input.removeAttribute("aria-activedescendant");
    }
  }

  function abrir() {
    if (desativado) return;
    renderizar();
    ul.hidden = false;
    aberta = true;
    input.setAttribute("aria-expanded", "true");
  }

  function fechar() {
    ul.hidden = true;
    aberta = false;
    indice = -1;
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
  }

  function escolher(valor) {
    input.value = valor;
    fechar();
    input.dispatchEvent(new Event("change", { bubbles: true }));
    aoEscolher?.(valor);
  }

  input.addEventListener("focus", () => {
    input.scrollIntoView({ block: "start", behavior: "smooth" });
    abrir();
  });
  input.addEventListener("input", abrir);
  input.addEventListener("blur", () => setTimeout(fechar, 150));

  input.addEventListener("keydown", (evento) => {
    if (!aberta) {
      if (evento.key === "ArrowDown" && !desativado) {
        evento.preventDefault();
        abrir();
      }
      return;
    }
    switch (evento.key) {
      case "ArrowDown":
        evento.preventDefault();
        marcar(indice + 1);
        break;
      case "ArrowUp":
        evento.preventDefault();
        marcar(indice - 1);
        break;
      case "Enter": {
        // Com a lista aberta, Enter escolhe (ou só fecha) e não envia o formulário.
        evento.preventDefault();
        const item = itens()[indice];
        if (item) escolher(item.dataset.valor);
        else fechar();
        break;
      }
      case "Escape":
        evento.preventDefault();
        fechar();
        break;
    }
  });

  // pointerdown sem preventDefault faria o input perder o foco antes do clique.
  ul.addEventListener("pointerdown", (evento) => evento.preventDefault());
  ul.addEventListener("mousedown", (evento) => evento.preventDefault());
  ul.addEventListener("click", (evento) => {
    const li = evento.target.closest('[role="option"]');
    if (li) escolher(li.dataset.valor);
  });

  return {
    desativar(valor) {
      desativado = Boolean(valor);
      if (desativado) fechar();
    },
    atualizar() {
      if (aberta) renderizar();
    },
    fechar,
  };
}
