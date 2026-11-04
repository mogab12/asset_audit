# Fotos de Equipamentos Não Cadastrados Implementation Plan

> **Nota de ambiente:** o fluxo padrão desta skill assume a ferramenta `bd`
> (beads) para rastrear tarefas como "epics"/"beads". Esse binário não está
> instalado neste projeto (confirmado durante o brainstorming) e este é um
> projeto pessoal de um único desenvolvedor, sem uso prévio de `bd`/ADRs. Por
> isso a execução deste plano acontece diretamente nesta sessão, tarefa por
> tarefa, com commits frequentes — sem `beads-superpowers:subagent-driven-development`
> nem `beads-superpowers:executing-plans` (que dependem de `bd`). As seções
> abaixo mantêm o checkbox `- [ ]` por tarefa para acompanhamento humano.

**Goal:** Permitir que o auditor fotografe, dentro de um setor, um
equipamento não patrimoniado/fora do sistema, organizando essas fotos por
setor e por aparelho numa aba própria ("Fotos"), e exportá-las num `.zip`
separado da planilha principal.

**Architecture:** Nova object store no IndexedDB (`fotos_aparelhos`) acessada
via `repositorio.js` (mesmo padrão das stores existentes). Três views novas
(`/fotos`, `/fotos/:setor`, `/fotos/:setor/:id`) seguindo o roteador por hash
já existente. Captura de foto reaproveita o padrão `<input type="file"
capture="environment">` já usado no leitor de QR, com um passo de
redimensionamento/compressão via `<canvas>`. Exportação usa um escritor de
`.zip` (formato STORE, sem compressão) escrito do zero no projeto — zero
dependências novas — e reaproveita o mecanismo de compartilhar/baixar já
existente em `arquivos.js`.

**Tech Stack:** JavaScript vanilla (ES modules), IndexedDB, Canvas API, File
API, Capacitor (`Filesystem`/`Share` no app Android nativo). Testes com
`node --test` (Node 18, já usado pelo projeto via `npm test` em `mobile/`).

## Global Constraints

- Sem dependências/bibliotecas novas (nem npm nem vendor) — confirmado com o
  usuário no brainstorming: o `.zip` é escrito à mão.
- Fotos são redimensionadas para no máximo ~1600px no lado maior e
  comprimidas em JPEG qualidade ~0.8 antes de salvar (decisão do usuário).
- Cadastro do aparelho tem nome genérico (obrigatório) e observação (opcional
  — decisão do usuário).
- Exportação de fotos é sempre um botão separado da exportação da planilha
  principal (`/arquivos`), vive na aba "Fotos".
- Não altera o fluxo de auditoria de itens já cadastrados (`auditar.js`).
- Todo arquivo `.js` novo/alterado em `mobile/` precisa: (a) entrar na lista
  `ARQUIVOS` do `service-worker.js` se for novo, com bump da constante
  `VERSAO` do cache; (b) ser copiado para
  `android-app/android/app/src/main/assets/public` antes do build do `.apk`
  (não há Node.js/`npx cap sync` disponível nesta máquina até a Tarefa 1 — a
  partir daí, `node` passou a estar disponível, então usar `npx cap sync
  android` normalmente dentro de `android-app/` na tarefa final, se o `node`
  resolver as dependências do Capacitor; caso contrário, copiar manualmente
  como nas sessões anteriores).

---

## KB check

`bd`/memória não disponíveis nesta sessão (tooling ausente). Busca manual no
repositório por specs/decisões anteriores sobre este tema: nenhuma (projeto
não tinha pasta `.internal/` antes deste brainstorming). `KB check: none`.

---

### Task 1: Escritor de `.zip` (`zip.js`) + testes

**Files:**
- Create: `mobile/js/zip.js`
- Test: `mobile/tests/zip.test.mjs`

**Interfaces:**
- Produces: `crc32(bytes: Uint8Array): number`, `montarZipBytes(arquivos:
  {caminho: string, bytes: Uint8Array}[], agora？: Date): Uint8Array`,
  `criarZip(arquivos): Blob` — usados pela Tarefa 6 (`arquivos.js`).

**Acceptance Criteria:**
- `crc32(new TextEncoder().encode(""))` é `0`.
- Um `.zip` gerado por `montarZipBytes` com 3 arquivos em pastas diferentes
  (nomes com acento) abre e extrai corretamente com a ferramenta `unzip` do
  sistema, com conteúdo byte-a-byte idêntico ao original, e `unzip -t` não
  reporta nenhum erro de CRC/estrutura.
- `criarZip(...)` devolve uma instância de `Blob` com `type ===
  "application/zip"`.

- [ ] **Step 1: Escrever `mobile/js/zip.js`**

```js
// Escritor de .zip mínimo (método STORE, sem compressão) — sem depender de
// nenhuma biblioteca de terceiros. As fotos já são JPEG (já comprimido),
// então comprimir de novo o conteúdo do .zip não compensa.

const TABELA_CRC32 = (() => {
  const tabela = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    tabela[n] = c >>> 0;
  }
  return tabela;
})();

export function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = TABELA_CRC32[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function dataHoraDos(data) {
  const hora = ((data.getHours() << 11) | (data.getMinutes() << 5) | (data.getSeconds() >> 1)) & 0xffff;
  const dia = (((data.getFullYear() - 1980) << 9) | ((data.getMonth() + 1) << 5) | data.getDate()) & 0xffff;
  return { hora, dia };
}

const u16 = (vista, pos, valor) => vista.setUint16(pos, valor, true);
const u32 = (vista, pos, valor) => vista.setUint32(pos, valor, true);

// Monta os bytes crus do .zip (sem Blob) — facilita testar sem depender do DOM.
export function montarZipBytes(arquivos, agora = new Date()) {
  const codificador = new TextEncoder();
  const { hora, dia } = dataHoraDos(agora);
  const entradas = arquivos.map((arquivo) => ({
    nome: codificador.encode(arquivo.caminho),
    dados: arquivo.bytes,
    crc: crc32(arquivo.bytes),
  }));

  const TAM_LOCAL = 30;
  const TAM_CENTRAL = 46;
  const TAM_FIM = 22;

  let tamanhoTotal = TAM_FIM;
  for (const entrada of entradas) {
    tamanhoTotal += TAM_LOCAL + entrada.nome.length + entrada.dados.length;
    tamanhoTotal += TAM_CENTRAL + entrada.nome.length;
  }

  const saida = new Uint8Array(tamanhoTotal);
  const vista = new DataView(saida.buffer);
  const offsetsLocais = [];
  let pos = 0;

  for (const entrada of entradas) {
    offsetsLocais.push(pos);
    u32(vista, pos, 0x04034b50); pos += 4;
    u16(vista, pos, 20); pos += 2;      // versão necessária p/ extrair
    u16(vista, pos, 0x0800); pos += 2;  // flag: nome de arquivo em UTF-8
    u16(vista, pos, 0); pos += 2;       // método: STORE (sem compressão)
    u16(vista, pos, hora); pos += 2;
    u16(vista, pos, dia); pos += 2;
    u32(vista, pos, entrada.crc); pos += 4;
    u32(vista, pos, entrada.dados.length); pos += 4;
    u32(vista, pos, entrada.dados.length); pos += 4;
    u16(vista, pos, entrada.nome.length); pos += 2;
    u16(vista, pos, 0); pos += 2;        // sem campo extra
    saida.set(entrada.nome, pos); pos += entrada.nome.length;
    saida.set(entrada.dados, pos); pos += entrada.dados.length;
  }

  const inicioDiretorio = pos;
  entradas.forEach((entrada, indice) => {
    u32(vista, pos, 0x02014b50); pos += 4;
    u16(vista, pos, 20); pos += 2;       // versão que gerou
    u16(vista, pos, 20); pos += 2;       // versão necessária
    u16(vista, pos, 0x0800); pos += 2;
    u16(vista, pos, 0); pos += 2;
    u16(vista, pos, hora); pos += 2;
    u16(vista, pos, dia); pos += 2;
    u32(vista, pos, entrada.crc); pos += 4;
    u32(vista, pos, entrada.dados.length); pos += 4;
    u32(vista, pos, entrada.dados.length); pos += 4;
    u16(vista, pos, entrada.nome.length); pos += 2;
    u16(vista, pos, 0); pos += 2;        // campo extra
    u16(vista, pos, 0); pos += 2;        // comentário do arquivo
    u16(vista, pos, 0); pos += 2;        // disco inicial
    u16(vista, pos, 0); pos += 2;        // atributos internos
    u32(vista, pos, 0); pos += 4;        // atributos externos
    u32(vista, pos, offsetsLocais[indice]); pos += 4;
    saida.set(entrada.nome, pos); pos += entrada.nome.length;
  });
  const tamanhoDiretorio = pos - inicioDiretorio;

  u32(vista, pos, 0x06054b50); pos += 4;
  u16(vista, pos, 0); pos += 2;
  u16(vista, pos, 0); pos += 2;
  u16(vista, pos, entradas.length); pos += 2;
  u16(vista, pos, entradas.length); pos += 2;
  u32(vista, pos, tamanhoDiretorio); pos += 4;
  u32(vista, pos, inicioDiretorio); pos += 4;
  u16(vista, pos, 0); pos += 2;         // sem comentário do arquivo .zip

  return saida;
}

export function criarZip(arquivos) {
  return new Blob([montarZipBytes(arquivos)], { type: "application/zip" });
}
```

- [ ] **Step 2: Escrever `mobile/tests/zip.test.mjs`**

```js
// Rode com: npm test (em mobile/) ou node --test tests/zip.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { crc32, montarZipBytes, criarZip } from "../js/zip.js";

test("crc32 do vazio é zero", () => {
  assert.equal(crc32(new TextEncoder().encode("")), 0);
});

test("montarZipBytes: round-trip via unzip do sistema", () => {
  const arquivos = [
    { caminho: "Pronto Socorro/Monitor sem plaqueta (#1)/foto-1.jpg", bytes: new TextEncoder().encode("conteudo-1") },
    { caminho: "Pronto Socorro/Monitor sem plaqueta (#1)/foto-2.jpg", bytes: new TextEncoder().encode("conteudo-2-um-pouco-maior") },
    { caminho: "UTI/Bomba de infusão (#2)/foto-1.jpg", bytes: new Uint8Array([0, 1, 2, 255, 254, 10]) },
  ];
  const bytes = montarZipBytes(arquivos, new Date(2026, 10, 4, 10, 30, 0));

  const dir = mkdtempSync(path.join(tmpdir(), "ziptest-"));
  try {
    const arquivoZip = path.join(dir, "teste.zip");
    writeFileSync(arquivoZip, bytes);

    // unzip -t valida CRC-32 e estrutura do arquivo inteiro.
    execFileSync("unzip", ["-t", arquivoZip]);

    execFileSync("unzip", ["-o", "-q", arquivoZip, "-d", dir]);
    for (const arquivo of arquivos) {
      const extraido = readFileSync(path.join(dir, arquivo.caminho));
      assert.deepEqual(new Uint8Array(extraido), arquivo.bytes, arquivo.caminho);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("criarZip devolve um Blob de application/zip", () => {
  const blob = criarZip([{ caminho: "a.txt", bytes: new TextEncoder().encode("x") }]);
  assert.ok(blob instanceof Blob);
  assert.equal(blob.type, "application/zip");
});
```

- [ ] **Step 3: Rodar os testes**

Run: `cd mobile && npm test` (ou `node --test tests/zip.test.mjs`)
Expected: todos os testes de `zip.test.mjs` e os 13 testes já existentes em
`logica.test.mjs` continuam passando.

- [ ] **Step 4: Commit**

```bash
git add mobile/js/zip.js mobile/tests/zip.test.mjs
git commit -m "feat: escritor de .zip (STORE) para exportar fotos de equipamentos"
```

---

### Task 2: Nova object store no IndexedDB

**Files:**
- Modify: `mobile/js/db.js`

**Interfaces:**
- Produces: object store `fotos_aparelhos` (keyPath `id`, autoincrement),
  usada pela Tarefa 3.

**Acceptance Criteria:**
- `VERSAO` do banco incrementada.
- Migração é aditiva (não recria/apaga stores existentes) — mesmo padrão já
  usado para `preferencias`/`conflitos`.

- [ ] **Step 1: Editar `mobile/js/db.js`**

Alterar:
```js
const VERSAO = 1;
```
para:
```js
const VERSAO = 2;
```

E dentro de `pedido.onupgradeneeded`, depois do bloco de `preferencias`,
adicionar:
```js
      if (!banco.objectStoreNames.contains("fotos_aparelhos")) {
        banco.createObjectStore("fotos_aparelhos", { keyPath: "id", autoIncrement: true });
      }
```

- [ ] **Step 2: Commit**

```bash
git add mobile/js/db.js
git commit -m "feat: object store fotos_aparelhos no IndexedDB"
```

---

### Task 3: Funções de acesso em `repositorio.js`

**Files:**
- Modify: `mobile/js/repositorio.js`

**Interfaces:**
- Consumes: `db.getAll`, `db.put`, `db.del` (já existentes); `hoje` de
  `./utils.js` (já exportada, precisa entrar no import existente).
- Produces: `fotosSetores()`, `aparelhosDoSetor(setor)`, `aparelho(id)`,
  `salvarAparelho({setor, nome, observacao})`, `atualizarAparelho(id,
  {nome, observacao})`, `adicionarFoto(aparelhoId, blob)`,
  `removerFoto(aparelhoId, fotoId)`, `removerAparelho(id)`,
  `todosAparelhosAgrupadosPorSetor()` — usadas pelas Tarefas 7, 8, 9 e 6.

**Acceptance Criteria:**
- Mesmo padrão de cache em memória + persistência das demais stores
  (`_equipamentos`, `_conflitos`).
- `inicializar()` carrega `fotos_aparelhos` e recalcula o próximo id de foto
  (mesmo padrão de `_proximoIdConflito`).

- [ ] **Step 1: Editar o import de `utils.js` em `repositorio.js`**

Trocar:
```js
import { compactar, gerarChave, tagValida, texto } from "./utils.js";
```
por:
```js
import { compactar, gerarChave, hoje, tagValida, texto } from "./utils.js";
```

- [ ] **Step 2: Adicionar estado e carregamento**

No topo, junto aos outros `let _..."`:
```js
let _fotosAparelhos = [];
let _proximoIdFoto = 1;
```

Dentro de `inicializar()`, depois de carregar `_preferencias`:
```js
  _fotosAparelhos = await db.getAll("fotos_aparelhos");
  _proximoIdFoto = 1 + _fotosAparelhos.reduce(
    (max, a) => a.fotos.reduce((m, f) => Math.max(m, f.id), max),
    0
  );
```

- [ ] **Step 3: Adicionar a seção de funções**

No final do arquivo, antes da seção de Preferências (ou depois — manter
perto das outras seções de "tabela"):
```js
// --- Fotos de equipamentos não cadastrados --------------------------------

export function fotosSetores() {
  const grupos = new Map();
  for (const aparelho of _fotosAparelhos) {
    grupos.set(aparelho.setor, (grupos.get(aparelho.setor) || 0) + 1);
  }
  return [...grupos.entries()]
    .map(([setor, total]) => ({ setor, total }))
    .sort((a, b) => a.setor.localeCompare(b.setor));
}

export function aparelhosDoSetor(setor) {
  return _fotosAparelhos
    .filter((a) => a.setor === setor)
    .sort((a, b) => a.nome.localeCompare(b.nome));
}

export function aparelho(id) {
  return _fotosAparelhos.find((a) => a.id === id) || null;
}

export async function salvarAparelho({ setor, nome, observacao = "" }) {
  const registro = {
    setor, nome: nome.trim(), observacao: observacao.trim(),
    criadoEm: hoje(), fotos: [],
  };
  const id = await db.put("fotos_aparelhos", registro);
  registro.id = id;
  _fotosAparelhos.push(registro);
  return registro;
}

export async function atualizarAparelho(id, { nome, observacao }) {
  const registro = _fotosAparelhos.find((a) => a.id === id);
  if (!registro) return;
  registro.nome = nome.trim();
  registro.observacao = (observacao || "").trim();
  await db.put("fotos_aparelhos", registro);
}

export async function adicionarFoto(aparelhoId, blob) {
  const registro = _fotosAparelhos.find((a) => a.id === aparelhoId);
  if (!registro) return;
  registro.fotos.push({ id: _proximoIdFoto++, blob, criadoEm: hoje() });
  await db.put("fotos_aparelhos", registro);
}

export async function removerFoto(aparelhoId, fotoId) {
  const registro = _fotosAparelhos.find((a) => a.id === aparelhoId);
  if (!registro) return;
  registro.fotos = registro.fotos.filter((f) => f.id !== fotoId);
  await db.put("fotos_aparelhos", registro);
}

export async function removerAparelho(id) {
  _fotosAparelhos = _fotosAparelhos.filter((a) => a.id !== id);
  await db.del("fotos_aparelhos", id);
}

export function todosAparelhosAgrupadosPorSetor() {
  const grupos = new Map();
  for (const registro of _fotosAparelhos) {
    if (!grupos.has(registro.setor)) grupos.set(registro.setor, []);
    grupos.get(registro.setor).push(registro);
  }
  return [...grupos.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([setor, aparelhos]) => ({
      setor,
      aparelhos: [...aparelhos].sort((a, b) => a.nome.localeCompare(b.nome)),
    }));
}
```

- [ ] **Step 4: Checar sintaxe**

Run: `node --check mobile/js/repositorio.js`
Expected: sem saída (sintaxe válida).

- [ ] **Step 5: Commit**

```bash
git add mobile/js/repositorio.js
git commit -m "feat: funções de repositório para fotos de aparelhos não cadastrados"
```

---

### Task 4: Caminhos de rota (`router-caminhos.js`)

**Files:**
- Modify: `mobile/js/router-caminhos.js`

**Interfaces:**
- Produces: `caminhoFotos(query?)`, `caminhoFotosSetor(setor, query?)`,
  `caminhoFotosAparelho(setor, id, query?)` — usadas pelas Tarefas 7, 8, 9,
  10.

**Acceptance Criteria:**
- Segue exatamente o mesmo padrão de `caminhoSetor`/`caminhoItem` (usa
  `montar`, que já cuida de `encodeURIComponent`).

- [ ] **Step 1: Adicionar ao final do arquivo**

```js
export const caminhoFotos = (query = {}) => montar("/fotos", query);
export const caminhoFotosSetor = (setor, query = {}) => montar(`/fotos/${setor}`, query);
export const caminhoFotosAparelho = (setor, id, query = {}) => montar(`/fotos/${setor}/${id}`, query);
```

- [ ] **Step 2: Commit**

```bash
git add mobile/js/router-caminhos.js
git commit -m "feat: caminhos de rota para a aba Fotos"
```

---

### Task 5: Compressão de foto (`imagem.js`)

**Files:**
- Create: `mobile/js/imagem.js`

**Interfaces:**
- Produces: `comprimirImagem(arquivo: File|Blob, opcoes?: {ladoMaximo?:
  number, qualidade?: number}): Promise<Blob>` — usada pela Tarefa 9
  (`views/fotos-aparelho.js`).

**Acceptance Criteria:**
- Redimensiona mantendo proporção, sem ampliar fotos já menores que o limite
  (`Math.min(1, ...)`).
- Devolve um `Blob` JPEG.
- **Não testável automaticamente nesta máquina** — `createImageBitmap` e
  `<canvas>` só existem num navegador real. Verificação é manual (ver Tarefa
  12 — smoke test no app rodando em `npm run servir` + Chrome, e teste no
  `.apk`).

- [ ] **Step 1: Escrever `mobile/js/imagem.js`**

```js
// Redimensiona e comprime uma foto antes de guardar no IndexedDB, pra não
// estourar o armazenamento do celular com fotos de câmera em alta resolução
// (a plaqueta/nº de série continua legível em ~1600px).
export async function comprimirImagem(arquivo, { ladoMaximo = 1600, qualidade = 0.8 } = {}) {
  const bitmap = await createImageBitmap(arquivo);
  const escala = Math.min(1, ladoMaximo / Math.max(bitmap.width, bitmap.height));
  const largura = Math.round(bitmap.width * escala);
  const altura = Math.round(bitmap.height * escala);

  const canvas = document.createElement("canvas");
  canvas.width = largura;
  canvas.height = altura;
  canvas.getContext("2d").drawImage(bitmap, 0, 0, largura, altura);
  bitmap.close();

  return await new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Falha ao gerar a imagem."))),
      "image/jpeg",
      qualidade
    );
  });
}
```

- [ ] **Step 2: Commit**

```bash
git add mobile/js/imagem.js
git commit -m "feat: compressão/redimensionamento de fotos antes de salvar"
```

---

### Task 6: Exportação em `.zip` (`arquivos.js`)

**Files:**
- Modify: `mobile/js/arquivos.js`

**Interfaces:**
- Consumes: `criarZip` (Tarefa 1), `repositorio.todosAparelhosAgrupadosPorSetor`
  (Tarefa 3), `repositorio.preferencia`.
- Produces: `exportarFotos(): Promise<void>` — usada pela Tarefa 7
  (`views/fotos.js`).

**Acceptance Criteria:**
- Reaproveita o mesmo mecanismo de compartilhar/baixar já usado por
  `exportar()` (extraído para uma função compartilhada).
- Nomes de setor/aparelho com caracteres inválidos em caminho de arquivo são
  sanitizados (não corrompem a estrutura do `.zip`).

- [ ] **Step 1: Extrair o helper de compartilhar/baixar**

Em `mobile/js/arquivos.js`, substituir o corpo de `exportar()`:
```js
export async function exportar() {
  const blob = planilha.gerar(repositorio.todos());
  const nome = nomeArquivoExportacao();

  if (window.Capacitor?.isNativePlatform?.()) {
    const { Filesystem, Share } = window.Capacitor.Plugins;
    const base64 = await blobParaBase64(blob);
    const { uri } = await Filesystem.writeFile({ path: nome, data: base64, directory: "CACHE" });
    await Share.share({ title: nome, files: [uri] });
    return;
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
```
por:
```js
async function compartilharOuBaixarArquivo(blob, nome) {
  if (window.Capacitor?.isNativePlatform?.()) {
    const { Filesystem, Share } = window.Capacitor.Plugins;
    const base64 = await blobParaBase64(blob);
    const { uri } = await Filesystem.writeFile({ path: nome, data: base64, directory: "CACHE" });
    await Share.share({ title: nome, files: [uri] });
    return;
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export async function exportar() {
  const blob = planilha.gerar(repositorio.todos());
  await compartilharOuBaixarArquivo(blob, nomeArquivoExportacao());
}
```

- [ ] **Step 2: Adicionar `exportarFotos()`**

No topo do arquivo, adicionar o import:
```js
import { criarZip } from "./zip.js";
```

E, depois de `exportar()`:
```js
function nomeArquivoFotos() {
  const auditor = compactar(repositorio.preferencia("auditor")) || "SEM_AUDITOR";
  const agora = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const carimbo = `${agora.getFullYear()}-${pad(agora.getMonth() + 1)}-${pad(agora.getDate())}_` +
                  `${pad(agora.getHours())}${pad(agora.getMinutes())}`;
  return `Fotos_Auditoria_${auditor}_${carimbo}.zip`;
}

// Substitui caracteres inválidos em caminho de arquivo (/, \, :, etc.) por
// "_", pra um nome de setor/aparelho digitado livremente não corromper a
// estrutura de pastas do .zip.
function nomeArquivoSeguro(nome) {
  return nome.replace(/[\\/:*?"<>|]/g, "_").trim() || "Sem nome";
}

export async function exportarFotos() {
  const grupos = repositorio.todosAparelhosAgrupadosPorSetor();
  const entradas = [];
  for (const { setor, aparelhos } of grupos) {
    for (const aparelho of aparelhos) {
      const pasta = `${nomeArquivoSeguro(setor)}/${nomeArquivoSeguro(aparelho.nome)} (#${aparelho.id})`;
      for (const [indice, foto] of aparelho.fotos.entries()) {
        const bytes = new Uint8Array(await foto.blob.arrayBuffer());
        entradas.push({ caminho: `${pasta}/foto-${indice + 1}.jpg`, bytes });
      }
    }
  }
  const blob = criarZip(entradas);
  await compartilharOuBaixarArquivo(blob, nomeArquivoFotos());
}
```

- [ ] **Step 3: Checar sintaxe e rodar a suíte de testes**

Run: `node --check mobile/js/arquivos.js && cd mobile && npm test`
Expected: sintaxe válida; os 13 testes de `logica.test.mjs` + os de
`zip.test.mjs` continuam passando (nenhum teste existente cobre
`arquivos.js` diretamente — isso é esperado, já era assim antes).

- [ ] **Step 4: Commit**

```bash
git add mobile/js/arquivos.js
git commit -m "feat: exportação das fotos de aparelhos em .zip"
```

---

### Task 7: Tela `/fotos` (lista de setores)

**Files:**
- Create: `mobile/js/views/fotos.js`

**Interfaces:**
- Consumes: `repositorio.fotosSetores()`, `arquivos.exportarFotos()`,
  `caminhoFotosSetor`.
- Produces: `render(container)` — registrada na rota `/fotos` (Tarefa 10).

**Acceptance Criteria:**
- Lista setores com ≥1 aparelho e a contagem.
- Estado vazio explica como começar.
- Botão "Exportar fotos" desabilitado quando não há nada pra exportar.

- [ ] **Step 1: Escrever `mobile/js/views/fotos.js`**

```js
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
```

- [ ] **Step 2: Checar sintaxe**

Run: `node --check mobile/js/views/fotos.js`
Expected: sem saída.

- [ ] **Step 3: Commit**

```bash
git add mobile/js/views/fotos.js
git commit -m "feat: tela de listagem de setores com fotos de aparelhos"
```

---

### Task 8: Tela `/fotos/:setor` (lista de aparelhos)

**Files:**
- Create: `mobile/js/views/fotos-setor.js`

**Interfaces:**
- Consumes: `repositorio.aparelhosDoSetor(setor)`, `caminhoFotos`,
  `caminhoFotosAparelho`, `router.aoSairDaRota`.
- Produces: `render(container, { params })` — registrada na rota
  `/fotos/:setor` (Tarefa 10).

**Acceptance Criteria:**
- Lista aparelhos do setor com miniatura da 1ª foto, nome e contagem de
  fotos.
- Revoga (`URL.revokeObjectURL`) as URLs de miniatura ao saírem da rota —
  não pode vazar memória a cada navegação.

- [ ] **Step 1: Escrever `mobile/js/views/fotos-setor.js`**

```js
// Lista de aparelhos não cadastrados fotografados dentro de um setor.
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
    return `
      <a class="cartao-aparelho" href="${caminhoFotosAparelho(setor, aparelho.id)}">
        ${miniatura}
        <span class="cartao-aparelho__nome">${escapeHtml(aparelho.nome)}</span>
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
```

- [ ] **Step 2: Checar sintaxe**

Run: `node --check mobile/js/views/fotos-setor.js`
Expected: sem saída.

- [ ] **Step 3: Commit**

```bash
git add mobile/js/views/fotos-setor.js
git commit -m "feat: tela de listagem de aparelhos fotografados por setor"
```

---

### Task 9: Tela `/fotos/:setor/:id` (criar/editar aparelho + fotos)

**Files:**
- Create: `mobile/js/views/fotos-aparelho.js`

**Interfaces:**
- Consumes: `repositorio.aparelho/salvarAparelho/atualizarAparelho/
  adicionarFoto/removerFoto/removerAparelho`, `imagem.comprimirImagem`,
  `caminhoFotosSetor`, `caminhoFotosAparelho`, `router.navegarPara`,
  `router.aoSairDaRota`.
- Produces: `render(container, { params })` — registrada na rota
  `/fotos/:setor/:id` (Tarefa 10). `id === "novo"` é o modo de criação.

**Acceptance Criteria:**
- Em modo criação: só nome + observação; ao salvar, cria o registro e
  navega para a URL do novo id (passa a mostrar a seção de fotos).
- Em modo edição: nome/observação editáveis + grade de fotos + botão "Tirar
  foto" (`<input capture="environment">`) + excluir foto individual +
  excluir aparelho inteiro (com confirmação).
- Adicionar/remover foto **não** perde o que o usuário tiver digitado nos
  campos de nome/observação ainda não salvos — atualiza só a grade de fotos
  via DOM, sem re-renderizar o formulário inteiro.
- URLs de objeto das fotos são revogadas ao sair da rota e a cada
  atualização da grade (sem vazamento).

- [ ] **Step 1: Escrever `mobile/js/views/fotos-aparelho.js`**

```js
// Cadastro de um equipamento não cadastrado: nome genérico, observação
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
               placeholder="Ex.: Monitor multiparâmetro sem plaqueta">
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
        <p class="dica">Fotografe a plaqueta de identificação, nº de série, modelo e fabricante do equipamento.</p>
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
```

- [ ] **Step 2: Checar sintaxe**

Run: `node --check mobile/js/views/fotos-aparelho.js`
Expected: sem saída.

- [ ] **Step 3: Commit**

```bash
git add mobile/js/views/fotos-aparelho.js
git commit -m "feat: tela de cadastro/edição de aparelho não cadastrado com fotos"
```

---

### Task 10: Ligar tudo — rotas, menu, botão no setor

**Files:**
- Modify: `mobile/js/app.js`
- Modify: `mobile/index.html`
- Modify: `mobile/js/views/setor.js`

**Interfaces:**
- Consumes: `fotos.render`, `fotosSetor.render`, `fotosAparelho.render`
  (Tarefas 7, 8, 9); `caminhoFotosSetor` (Tarefa 4).

**Acceptance Criteria:**
- As 3 rotas novas respondem.
- Link "Fotos" aparece no menu do topo.
- Botão "Aparelho não cadastrado" aparece na tela do setor, ao lado de "Ler
  QR code", e leva para `/fotos/:setor` do setor atual (sem precisar
  escolher o setor de novo).

- [ ] **Step 1: Registrar as rotas em `mobile/js/app.js`**

Adicionar os imports (junto aos outros `import * as ... from "./views/..."`):
```js
import * as fotos from "./views/fotos.js";
import * as fotosSetor from "./views/fotos-setor.js";
import * as fotosAparelho from "./views/fotos-aparelho.js";
```

Adicionar os registros (junto aos outros `router.registrar(...)`, antes de
`atualizarCabecalho()`):
```js
  router.registrar("/fotos", fotos.render);
  router.registrar("/fotos/:setor", fotosSetor.render);
  router.registrar("/fotos/:setor/:id", fotosAparelho.render);
```

- [ ] **Step 2: Adicionar o link no menu em `mobile/index.html`**

Em `<nav class="menu">`, adicionar depois do link "Planilhas":
```html
<a href="#/fotos">Fotos</a>
```

- [ ] **Step 3: Adicionar o botão em `mobile/js/views/setor.js`**

Importar `caminhoFotosSetor` junto ao import existente de
`router-caminhos.js`:
```js
import { caminhoInicio, caminhoSetor, caminhoFotosSetor } from "../router-caminhos.js";
```

No cabeçalho da tela do setor, ao lado do botão "Ler QR code" (dentro de
`<div class="cabecalho-setor__linha">`):
```html
<a class="botao" href="${caminhoFotosSetor(nome)}">Aparelho não cadastrado</a>
```

- [ ] **Step 4: Checar sintaxe dos 3 arquivos**

Run: `node --check mobile/js/app.js && node --check mobile/js/views/setor.js`
Expected: sem saída.

- [ ] **Step 5: Commit**

```bash
git add mobile/js/app.js mobile/index.html mobile/js/views/setor.js
git commit -m "feat: liga a aba Fotos nas rotas, no menu e na tela do setor"
```

---

### Task 11: CSS das novas telas

**Files:**
- Modify: `mobile/css/estilo.css`

**Acceptance Criteria:**
- Layout funciona em largura de celular (mesma faixa das telas existentes).
- Reaproveita variáveis/classes já existentes (`--cinza-claro` etc.) em vez
  de inventar uma paleta nova.

- [ ] **Step 1: Inspecionar as variáveis/classes existentes**

Antes de escrever CSS novo, ler o início de `mobile/css/estilo.css` (bloco
`:root` com as variáveis de cor) e as regras de `.setor`, `.item`, `.botao`
já existentes, pra reusar exatamente os mesmos tokens (não inventar cores
novas).

- [ ] **Step 2: Adicionar as regras novas**

Ao final do arquivo:
```css
.bloco__cabecalho {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: .75rem;
  flex-wrap: wrap;
}

.lista-aparelhos {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
  gap: .75rem;
}

.cartao-aparelho {
  display: flex;
  flex-direction: column;
  gap: .25rem;
  padding: .5rem;
  border-radius: 12px;
  background: var(--cinza-claro);
  text-decoration: none;
  color: inherit;
}

.cartao-aparelho__miniatura {
  width: 100%;
  aspect-ratio: 1;
  object-fit: cover;
  border-radius: 8px;
  background: var(--suave);
}

.cartao-aparelho__miniatura--vazia {
  display: block;
}

.cartao-aparelho__nome {
  font-weight: 600;
  overflow-wrap: anywhere;
}

.cartao-aparelho__conta {
  font-size: .85rem;
  color: var(--suave);
}

.grade-fotos {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
  gap: .75rem;
  margin-top: .5rem;
}

.grade-fotos__item {
  display: flex;
  flex-direction: column;
  gap: .35rem;
}

.grade-fotos__item img {
  width: 100%;
  aspect-ratio: 1;
  object-fit: cover;
  border-radius: 8px;
}

.botao--pequeno {
  padding: .25rem .5rem;
  font-size: .8rem;
}
```

(Checar se `.botao--perigo`, `.botao--discreto`, `.dica`, `.suave`,
`.formulario`, `.campo`, `.acoes`, `.cabecalho-setor__linha` já existem com
esses nomes exatos — já são usados em `setor.js`/`auditar.js` — e ajustar se
algum nome estiver diferente do que foi assumido acima.)

- [ ] **Step 3: Commit**

```bash
git add mobile/css/estilo.css
git commit -m "feat: estilos das telas de fotos de aparelhos"
```

---

### Task 12: Cache offline, smoke test manual e build do `.apk`

**Files:**
- Modify: `mobile/service-worker.js`
- Sync: `android-app/android/app/src/main/assets/public`
- Build: `android-app/android/app/build/outputs/apk/debug/app-debug.apk`
- Modify: repo root `app-debug.zip`

**Acceptance Criteria:**
- `service-worker.js` lista todos os arquivos novos e tem `VERSAO` do cache
  incrementada.
- App carrega sem erros no console ao abrir `/`, `/fotos`,
  `/fotos/:setor`, `/fotos/:setor/novo` (smoke test via `npm run servir` +
  Chrome, já que não há emulador Android disponível nesta máquina para
  testar a câmera de verdade).
- Build Gradle (`assembleDebug`) conclui com sucesso.
- `.apk` final sincronizado em `app-debug.zip` na raiz do repo.

- [ ] **Step 1: Atualizar `mobile/service-worker.js`**

Trocar:
```js
const VERSAO = "v1";
```
por:
```js
const VERSAO = "v2";
```

E adicionar à lista `ARQUIVOS` (ordem alfabética, como o resto da lista):
```js
  "./js/imagem.js",
  "./js/zip.js",
  "./js/views/fotos.js",
  "./js/views/fotos-aparelho.js",
  "./js/views/fotos-setor.js",
```

- [ ] **Step 2: Smoke test manual com o app real, num navegador real**

```bash
cd mobile && npm run servir &
sleep 1
google-chrome --headless=new --disable-gpu --virtual-time-budget=4000 \
  --screenshot=/tmp/claude/fotos-inicio.png http://localhost:8000/#/fotos 2>&1 | grep -iE "error|exception" || true
kill %1
```
Expected: nenhuma linha de erro/exceção no stderr do Chrome; a captura de
tela mostra a tela "Fotos de equipamentos não cadastrados" sem renderização
quebrada. Repetir trocando a URL por `#/`, `#/fotos/UTI` e
`#/fotos/UTI/novo` pra cobrir as 3 rotas novas e confirmar que a navegação
por hash + os formulários aparecem corretamente. (A câmera/captura de foto
em si não é testável headless — depende de hardware real; ficará para teste
manual no celular depois da instalação do `.apk`.)

- [ ] **Step 3: Sincronizar `mobile/` para dentro do projeto Android**

```bash
cd "android-app" && npx cap sync android
```
Se o `npx cap sync` falhar (dependências do Capacitor não resolvidas nesta
máquina), copiar manualmente todo arquivo novo/alterado de `mobile/` para
`android-app/android/app/src/main/assets/public/`, preservando a estrutura
de pastas, e então confirmar com:
```bash
diff -rq "../mobile" app/src/main/assets/public --exclude=.git --exclude=cordova.js --exclude=cordova_plugins.js
```
Expected: nenhuma diferença (ou só diferenças já esperadas/documentadas).

- [ ] **Step 4: Gerar o `.apk`**

```bash
cd android-app/android && ./gradlew assembleDebug --offline
```
Expected: `BUILD SUCCESSFUL`.

- [ ] **Step 5: Atualizar `app-debug.zip` na raiz do repositório**

```bash
cd "/home/mogab/Documents/Inventário HU/auditoria_ativos"
rm -f app-debug.zip
cp android-app/android/app/build/outputs/apk/debug/app-debug.apk /tmp/app-debug.apk
(cd /tmp && zip -q app-debug.zip app-debug.apk)
cp /tmp/app-debug.zip app-debug.zip
rm -f /tmp/app-debug.apk /tmp/app-debug.zip
```

- [ ] **Step 6: Commit final e push**

```bash
git add mobile/service-worker.js android-app app-debug.zip
git commit -m "feat: fotos de equipamentos não cadastrados (organizadas por setor/aparelho, exportáveis em .zip)"
git push origin main
```

---

## Fora de escopo nesta implementação (ver spec)

- OCR/leitura automática de nº de série/modelo nas fotos.
- Exportação parcial (por setor) — só exportação de tudo.
- Alterar o fluxo de auditoria de itens já cadastrados.
- Limite/alerta de uso de armazenamento do IndexedDB.
