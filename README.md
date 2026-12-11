# Auditoria de Ativos

Aplicativo Android para inventário de equipamentos hospitalares, compatível com
as planilhas exportadas pelo **Effort (GlobalThings)**.

- Funciona **100% offline**: tudo fica guardado no próprio celular.
- Lê o **QR code** das etiquetas do Effort pela câmera.
- Permite **fotografar aparelhos que não estão no sistema** e exportar as fotos.
- Junta o trabalho de vários auditores por meio de planilhas Excel.

---

## 📲 Instalação

> **O aplicativo pronto para instalar está no arquivo [`app-debug.zip`](app-debug.zip), na raiz deste repositório.**

1. **Baixe** o arquivo [`app-debug.zip`](app-debug.zip) (no GitHub, abra o arquivo e toque em *Download*).
2. **Extraia** o `.zip`. Dentro dele está o arquivo **`app-debug.apk`**.
3. **Copie** o `app-debug.apk` para o celular (cabo USB, Google Drive, WhatsApp, cartão SD etc.).
4. No celular, **abra o `app-debug.apk`** pelo gerenciador de arquivos.
5. Na primeira vez, o Android pede para **permitir a instalação de apps de fontes desconhecidas**. Autorize só para o aplicativo que você usou para abrir o arquivo.
6. Toque em **Instalar**. O ícone **"Auditoria de Ativos"** aparece na tela inicial.

Requisito: **Android 7.0 ou superior**.

Na primeira leitura de QR code ou foto, o Android pede permissão para usar a
**câmera**. Toque em **Permitir**.

> **Atualizando para uma versão nova:** instale o novo `.apk` por cima; os dados
> do celular são mantidos. Se o Android recusar ("conflito com pacote
> existente"), será preciso desinstalar a versão antiga, o que **apaga os dados**.
> Antes disso, use **Planilhas → Exportar planilha**, **Fotos → Exportar tabela** e **Fotos → Exportar fotos**.

---

## Como usar

### 1. Preparar a auditoria

O app é instalado **vazio**: nenhuma planilha do hospital vem dentro dele.
Antes de começar, carregue os dois arquivos exportados do Effort:

1. Toque no nome no topo da tela (**"Definir auditor"**) e informe o seu nome. Ele é gravado na coluna *Executante*.
2. Em **Planilhas → Importar**, selecione a **planilha de auditoria** exportada pelo Effort e escolha **Substituir**.
3. Em **Planilhas → Base de equipamentos (Effort)**, selecione a **planilha de equipamentos** do Effort (colunas ID, TAG, Setor...) e toque em **Atualizar base**. Sem ela, o leitor de QR code não reconhece as etiquetas.

### 2. Auditar um setor

Na tela inicial, **pesquise o setor** pelo nome ou pela sigla. A busca entende
abreviações comuns: `CME` encontra *Central de Material e Esterilização*, `PS`
encontra *Pronto Socorro*, `UTI` e `unidade` encontram *Unidade de Terapia
Intensiva*.

Dentro do setor:

- A lista mostra os itens **pendentes**. Use as abas para ver os auditados ou todos.
- **Pesquise** por TAG, patrimônio, número de série ou nome. A busca ignora maiúsculas, acentos, espaços e pontuação: `binf0321`, `BINF-0321` e `Binf 0321` encontram o mesmo item.
- Toque em **Ler QR code** e aponte para a etiqueta do Effort. O equipamento é registrado automaticamente como *Conforme* (ou *Encontrado em outro local*, se for de outro setor). O celular vibra uma vez, ou duas se o item já tinha sido auditado antes.
- Se o equipamento **não está neste setor**, o app procura nos outros e mostra onde ele está cadastrado. Abra o item a partir desse aviso para registrar que foi encontrado aqui.

### 3. Formulário de auditoria

| Campo | O que faz |
|---|---|
| **Onde foi encontrado** | Vem com o setor onde o item deveria estar. Se for diferente, ele é registrado como *Encontrado em outro local*. |
| **Situação da TAG** | Conforme, Pendente, Sem plaqueta ou Plaqueta rasurada. *Pendente* mantém o item como não auditado. |
| **Conferir TAG, nº de série, patrimônio e modelo** | Corrige os dados encontrados no equipamento. O valor original continua nas colunas *Anterior*. |
| **Observação** | Texto livre. |

Para corrigir um registro, abra o item e salve de novo, ou use **Desfazer auditoria**.

### 4. Aparelhos fora do sistema (fotos)

Encontrou um aparelho que não existe no sistema (não aparece em nenhum
setor na pesquisa)? Aparelhos sem patrimônio que já estão cadastrados devem
ser auditados normalmente, pelo formulário.

1. Dentro do setor, toque em **Aparelho fora do sistema**.
2. Toque em **+ Novo aparelho** e preencha:

| Campo | O que fazer |
|---|---|
| **Setor** | Escolha o setor onde o aparelho está. Vem com o setor atual. |
| **Plano descrição (nome do equipamento)** | Escolha da lista. A lista vem dos equipamentos da planilha de auditoria já importada. |
| **Fabricante** | Escolha da lista. Os fabricantes já usados com aquele nome aparecem primeiro. |
| **Modelo** | Escolha da lista. Os modelos daquele fabricante aparecem primeiro. |
| **Nº de série** e **Patrimônio** | Texto livre, opcionais. |
| **Tipo de posse** | Próprio, Comodato, Locado ou Emprestado. É obrigatório. Na tabela exportada, esta coluna se chama *Situação do Equipamento*. |
| **Observação** | Texto livre, opcional. |

Quando o aparelho não está na lista, marque a caixinha:

- **Fabricante não encontrado**: o fabricante vira texto livre. O modelo também vira texto livre (a caixinha do modelo é marcada junto).
- **Modelo não encontrado**: só o modelo vira texto livre.

O campo de texto livre pode ficar vazio. Escolher um valor fora da lista,
sem marcar a caixinha, dá erro e o aparelho não é salvo.

3. Toque em **Tirar foto** quantas vezes precisar. Fotografe **todas** as informações que o aparelho tiver: **plaqueta de identificação, número de série, modelo e fabricante**.

Na aba **Fotos** há dois botões, em arquivos separados:

- **Exportar tabela**: gera uma planilha `.xlsx` com uma linha por aparelho, nesta ordem de colunas: *Setor | Modelo | Plano Descrição | Fabricante | Situação do Equipamento | Nº Série | Patrimônio*.
- **Exportar fotos**: gera um `.zip` com uma pasta por plano descrição. Dentro, cada foto é nomeada com o fabricante, o identificador (nº de série; se não houver, o patrimônio; se não houver nenhum, `SEM-ID-<n>`) e o número da foto:

```
Fotos_Auditoria_NOME_DATA.zip
└── MONITOR MULTIPARAMETRICO/
    ├── SHIMADZU_12345_1.jpg
    ├── SHIMADZU_12345_2.jpg
    └── MINDRAY_SEM-ID-7_1.jpg
```

Aparelhos sem fotos aparecem na tabela, mas não geram arquivos no `.zip`.

### 5. TAGs fora do padrão

O padrão esperado é **letras seguidas de números**, com hífen opcional:
`BINF1234`, `BINF-1234` e `CENT-0002` são aceitas; `174-0001` e `1234BINF` são
sinalizadas. Elas são gravadas normalmente, mas aparecem marcadas na lista. O
link **TAGs fora do padrão**, na tela inicial, mostra todas por setor.

### 6. Vários auditores: juntar o trabalho

Cada celular guarda os próprios dados. Para consolidar:

1. Todos importam a **mesma planilha** do Effort no início.
2. No fim, cada um usa **Planilhas → Exportar planilha**, que gera `Auditoria_de_Ativos_NOME_DATA.xlsx` com as mesmas colunas do Effort.
3. No celular que vai consolidar, em **Planilhas → Importar**, selecione **todos** os arquivos de uma vez e escolha **Juntar**.

Quando o mesmo equipamento aparece mais de uma vez:

| Situação | Resultado |
|---|---|
| Os dois pendentes | Mantém o que já existe |
| Um pendente e outro auditado | Fica o auditado |
| Os dois auditados e iguais | Mantém o que já existe |
| Os dois auditados e diferentes | **Conflito**: você escolhe na tela *Conflitos* |

Executante e data não entram na comparação. Diferenças só de maiúsculas ou
espaços também são ignoradas.

### 7. Outras opções em *Planilhas*

- **Base de equipamentos (Effort):** atualiza a base usada pelo leitor de QR code a partir de uma exportação nova do Effort.
- **Apagar base:** digite `APAGAR` para limpar todos os equipamentos e conflitos deste celular.

### Problemas comuns

| Sintoma | Solução |
|---|---|
| O Android não deixa instalar o `.apk` | Permita "instalar apps desconhecidos" para o gerenciador de arquivos em uso |
| A câmera não abre | Em *Ajustes → Apps → Auditoria de Ativos → Permissões*, libere a câmera |
| "ID não encontrado na base de equipamentos" ao ler um QR code | Importe a planilha de equipamentos do Effort em *Planilhas → Base de equipamentos* |
| "Colunas obrigatórias não encontradas" | A planilha precisa ter pelo menos *Equipamento* e *Setor Origem* ou *Setor Atual* na primeira linha |
| "O arquivo não parece ser uma planilha" | Só são aceitos `.xls` e `.xlsx`. Abra no Excel e salve como `.xlsx` |

---

## Para desenvolvedores

### Estrutura

```
auditoria_ativos/
├── app-debug.zip        Aplicativo pronto para instalar (.apk dentro)
├── mobile/              O aplicativo em si (HTML, CSS e JavaScript, sem build)
│   ├── index.html
│   ├── css/estilo.css   Visual (cores nas variáveis do início do arquivo)
│   ├── js/
│   │   ├── config.js    Padrão de TAG, nomes de colunas, situações da TAG
│   │   ├── aparelhos-fora.js  Cadastro de aparelhos fora do sistema (regras puras, testadas)
│   │   ├── views/       Uma tela por arquivo
│   │   ├── vendor/      SheetJS (Excel) e jsQR
│   │   └── ...          Banco local, regras, leitor de QR, exportação
│   └── tests/           Testes automatizados (node --test)
└── android-app/         Projeto Android (Capacitor) que empacota mobile/ no .apk
```

### Gerar o `.apk`

Requisitos: Node.js 22+, JDK 17+ e Android SDK (platform 36, build-tools).

```bash
cd android-app
npm install                  # só na primeira vez
npx cap sync android         # copia mobile/ para dentro do projeto Android
cd android
./gradlew assembleDebug
```

O `.apk` é gerado em
`android-app/android/app/build/outputs/apk/debug/app-debug.apk`. Para publicar,
compacte-o como `app-debug.zip` na raiz do repositório.

### Testes

Os testes usam apenas dados fictícios gerados no próprio teste.

```bash
cd mobile
npm test
```

### Alterações comuns

Todas em `mobile/js/config.js`:

- **Padrão de TAG:** `PADRAO_TAG` (expressão regular).
- **Situações da TAG:** `SITUACOES_TAG`. A chave é o texto gravado na planilha; o valor é o texto exibido.
- **Nome de uma coluna do Effort:** `COLUNAS`. A leitura ignora maiúsculas, acentos e a ordem das colunas.

Ao alterar arquivos de `mobile/`, aumente `VERSAO` em `mobile/service-worker.js`
para que a versão instalada pelo navegador (PWA) baixe os arquivos novos.
