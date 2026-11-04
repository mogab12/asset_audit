# Fotos de equipamentos não cadastrados

## Contexto

Durante a auditoria, o auditor às vezes encontra, dentro de um setor, um
equipamento que não foi patrimoniado ou que não consta na base importada do
Effort (não existe item correspondente em `repositorio`). Hoje não há como
registrar esse achado — o fluxo de auditoria (`views/auditar.js`) só funciona
para itens que já existem na base.

Esta funcionalidade cria um registro paralelo, independente da planilha
principal: o auditor fotografa o equipamento não cadastrado (plaqueta, nº de
série, modelo, fabricante), dá um nome genérico pra identificá-lo depois, e
pode exportar todas essas fotos organizadas por setor/aparelho num arquivo
separado — sem misturar com a exportação da planilha de auditoria.

## Modelo de dados

Nova object store no IndexedDB (`mobile/js/db.js`), `fotos_aparelhos`, com bump
de `VERSAO` (migração aditiva — `onupgradeneeded` já só cria stores que não
existem, sem tocar nas existentes):

```js
{
  id: number,           // autoincrement
  setor: string,         // nome do setor (igual a setor_grupo dos equipamentos)
  nome: string,          // nome genérico dado pelo usuário no cadastro
  observacao: string,    // texto livre opcional
  criadoEm: string,       // data (formato igual a utils.hoje())
  fotos: [
    { id: number, blob: Blob, criadoEm: string }
  ]
}
```

Fotos ficam aninhadas no próprio registro do aparelho (mesmo espírito das
outras stores: um registro = uma "linha" completa). Não há necessidade de uma
store separada para fotos — o volume por aparelho é pequeno (poucas fotos).

Acesso a essa store entra em `repositorio.js`, numa seção nova
`--- Fotos de equipamentos não cadastrados ---`, com funções:

- `fotosSetores()` — setores com ≥1 aparelho cadastrado + contagem.
- `aparelhosDoSetor(setor)` — lista de aparelhos daquele setor.
- `aparelho(id)` — um aparelho por id.
- `salvarAparelho(dados)` / `atualizarAparelho(id, dados)` — cria/atualiza nome
  e observação.
- `adicionarFoto(aparelhoId, blob)` / `removerFoto(aparelhoId, fotoId)`.
- `removerAparelho(id)`.
- `todosAparelhosAgrupadosPorSetor()` — usado pela exportação.

## Navegação e telas

Nova aba **"Fotos"** no menu do topo (`index.html`), rota `/fotos`.

- **`/fotos`** (`views/fotos.js`): lista de setores com aparelhos cadastrados
  (nome do setor + contagem), ordenada como a lista de setores da tela
  inicial. Botão **"Exportar fotos"** no topo, que gera e compartilha/baixa o
  `.zip` com tudo. Estado vazio explica como começar (ir a um setor e tocar em
  "Aparelho não cadastrado").
- **`/fotos/:setor`** (`views/fotos-setor.js`): lista de aparelhos daquele
  setor — nome, miniatura da 1ª foto, nº de fotos. Botão **"+ Novo
  aparelho"** no topo, que leva a `/fotos/:setor/novo`.
- **`/fotos/:setor/:id`** (`views/fotos-aparelho.js`, `id` pode ser o literal
  `"novo"` para criar): formulário com:
  - campo **Nome genérico** (obrigatório);
  - campo **Observação** (opcional, texto livre);
  - grade de fotos já anexadas, cada uma com botão de excluir;
  - botão **"Tirar foto"** — `<input type="file" accept="image/*"
    capture="environment">`, mesmo padrão já usado no fallback de câmera do
    leitor de QR (`setor.js`/`qr.js`). Cada toque tira e anexa uma foto nova
    (sem o atributo `multiple` — captura sequencial, uma por vez, como já
    acontece hoje no fallback de foto do QR code);
  - mensagem fixa acima do botão: *"Fotografe a plaqueta de identificação, nº
    de série, modelo e fabricante do equipamento."*
  - botão **"Excluir aparelho"** (com confirmação), disponível ao editar um
    aparelho já existente.

Em `views/setor.js`, novo botão **"Aparelho não cadastrado"** ao lado do botão
"Ler QR code" já existente, linkando direto para `/fotos/:nomeDoSetorAtual`
(o setor já é conhecido pelo contexto — não precisa ser escolhido de novo).

## Captura e compressão

Ao escolher/tirar uma foto pelo input de arquivo, ela é desenhada num
`<canvas>` (via `createImageBitmap`/`Image` + `drawImage`), redimensionada
para no máximo ~1600px no lado maior (mantendo proporção) e exportada com
`canvas.toBlob("image/jpeg", 0.8)` antes de ser passada para
`repositorio.adicionarFoto`. Isso evita que fotos de câmera em alta resolução
(vários MB cada) estourem o armazenamento do celular depois de várias fotos.

## Exportação em `.zip`

Função nova `exportarFotos()` em `arquivos.js` (mesmo módulo que já faz
`exportar()` da planilha, e já tem o helper `blobParaBase64` e a lógica
Capacitor/navegador que `exportarFotos()` reaproveita) que:

1. Lê `repositorio.todosAparelhosAgrupadosPorSetor()`.
2. Monta entradas de um `.zip` no formato **STORE** (sem compressão — as
   fotos já estão em JPEG, comprimir de novo não compensa), com caminho
   `Setor/NomeDoAparelho (#id)/foto-1.jpg`, `foto-2.jpg`, etc. O sufixo
   `(#id)` evita colisão quando dois aparelhos do mesmo setor têm o mesmo
   nome.
3. Implementação do `.zip` é escrita no próprio projeto (sem vendorizar
   biblioteca de terceiros) — formato STORE é simples: cabeçalho local por
   arquivo, dados crus, directory central, CRC32. Fica num módulo pequeno e
   isolado (`mobile/js/zip.js`), com uma função pura `criarZip(arquivos)` que
   recebe `[{ caminho, bytes }]` e devolve um `Blob` — sem depender de
   `repositorio` nem do DOM, testável isoladamente.
4. Gera um `Blob` e reaproveita exatamente o mesmo mecanismo de
   compartilhar/baixar já existente em `arquivos.exportar()` — Capacitor
   `Filesystem`+`Share` no app nativo Android, link `<a download>` no
   navegador.
5. Nome do arquivo: `Fotos_Auditoria_<auditor>_<data_hora>.zip` (mesmo padrão
   de `arquivos.nomeArquivoExportacao()`).

Esse botão de exportação é **separado** do botão de exportar a planilha
principal (que continua em `/arquivos` exportando só os equipamentos
auditados) — fica dentro da aba "Fotos".

## Offline / cache / build

- `mobile/js/db.js`: bump de `VERSAO` (nova store).
- `mobile/js/app.js`: registra as 3 novas rotas.
- `mobile/service-worker.js`: adiciona os novos arquivos `.js` à lista
  `ARQUIVOS` e faz bump da constante `VERSAO` do cache (senão o PWA instalado
  continua servindo a versão antiga em cache).
- `android-app/android/app/src/main/assets/public`: sincronizar os arquivos
  novos/alterados de `mobile/` antes de gerar o `.apk` (mesmo processo manual
  já usado, já que não há Node.js disponível nesta máquina para `npx cap
  sync`).

## Fora de escopo (YAGNI, por ora)

- Não altera o fluxo de auditoria de itens já cadastrados (`auditar.js`) —
  essa funcionalidade é só para o que **não** está na base.
- Não faz OCR nem tenta ler nº de série/modelo da foto — é só evidência
  fotográfica, a leitura é manual depois.
- Exportação é sempre de tudo (todos os setores/aparelhos) — não há
  exportação parcial por setor nesta primeira versão.
- Não há limite de armazenamento/alerta de quota — o volume esperado
  (uso pessoal, poucos aparelhos por auditoria) não justifica isso agora.
