# md-utils

Ver e editar Markdown na mesma tela, sem ver a sintaxe. Você escreve no documento já formatado, e o que sai é um `.md` normal.

![O editor no tema claro: a lista de documentos à esquerda e o documento formatado à direita](docs/claro.png)

- **Uma tela só:** clique no texto e escreva. A barra tem seção, negrito, listas, caixas, tabela e código.
- **O arquivo é respeitado:** o que você não editou sai idêntico, com as mesmas linhas vazias, marcadores e comentários.
- **Markdown a um clique:** quem prefere a sintaxe troca de modo sem perder nada. No modo visual, digitar `## ` ou `- ` também formata.
- **Preto e branco:** um tema minimalista, claro ou escuro.

| Escuro | Modo Markdown |
|---|---|
| ![O mesmo documento no tema escuro](docs/escuro.png) | ![O texto do arquivo .md](docs/markdown.png) |

## Baixar e testar

1. Em [Releases](https://github.com/LucasDiasJorge/md-utils/releases), baixe `md-utils-windows.exe` ou `md-utils-linux`.
2. Ponha o arquivo numa pasta que tenha `.md`.
3. Abra. No Windows, dois cliques; se aparecer o aviso do SmartScreen, clique em **Mais informações › Executar assim mesmo** (o programa não é assinado). No Linux:

```bash
chmod +x md-utils-linux && ./md-utils-linux
```

O navegador abre com os documentos da pasta, e cada mudança é salva sozinha. Para fechar, feche a janela do terminal.

Pelo terminal, dá para escolher a pasta: `md-utils-windows.exe C:\notas`. Veja as opções com `--ajuda`.

Com o Rust instalado, também funciona assim, em qualquer sistema:

```bash
cargo install --git https://github.com/LucasDiasJorge/md-utils
```

**Seus arquivos:** o programa só atende o seu computador, recusa pedidos de outros sites e não sai da pasta escolhida. Se um arquivo mudar no disco enquanto você edita, ele pergunta antes de escrever por cima.

## Usar em outros projetos

São duas partes, que funcionam juntas ou separadas:

| Parte | Feita em | Onde | O que faz |
|---|---|---|---|
| Front | HTML, CSS e TypeScript, sem dependências | `src/` | O editor e o leitor, para qualquer página |
| Backend | Rust | `backend/` | Lista, lê e salva os `.md` de uma pasta |

## Backend (Rust)

```toml
[dependencies]
md-utils = { git = "https://github.com/LucasDiasJorge/md-utils", default-features = false }
```

```rust
use md_utils::Pasta;

let pasta = Pasta::abrir("docs")?;
for caminho in pasta.listar()? {
    println!("{caminho}");
}
let doc = pasta.ler("guia.md")?;
pasta.salvar("guia.md", "# Novo\n", Some(&doc.versao))?; // falha se mudou no disco
pasta.criar("notas/ideia.md", "")?;
```

Num app Tauri, cada comando é uma linha:

```rust
#[tauri::command]
fn ler(pasta: tauri::State<md_utils::Pasta>, caminho: &str) -> Result<md_utils::Documento, String> {
    pasta.ler(caminho).map_err(|e| e.to_string())
}
```

Sem `default-features = false`, vem também o `md_utils::servidor`, que é o programa de cima: a página pronta e a API HTTP.

## Front (HTML, CSS e TypeScript)

```bash
npm install github:LucasDiasJorge/md-utils
```

Use o endereço completo: no npm, o nome `md-utils` é de outro pacote. A pasta `dist/` vem pronta no repositório, então também dá para copiá-la para um projeto sem npm (é o `md-utils-front.zip` da release).

### Editar

```js
import { editorMarkdown } from "md-utils";
import "md-utils/estilo.css";

const editor = editorMarkdown({
  texto: "# Olá\n",
  aoMudar: (md) => console.log(md),
  aoSalvar: (md) => salvar(md), // Ctrl+S
});
document.querySelector("#editor").append(editor.elemento);

editor.texto(); // o Markdown de agora
```

Sem bundler, use os arquivos direto:

```html
<link rel="stylesheet" href="/md-utils/dist/estilo.css" />
<script type="module">
  import { editorMarkdown } from "/md-utils/dist/index.js";
</script>
```

### Só ver

```js
import { renderizarMarkdown } from "md-utils";

document.querySelector("#ver").replaceChildren(renderizarMarkdown("**Olá**"));
```

### React

```jsx
import { useEffect, useRef } from "react";
import { editorMarkdown } from "md-utils";
import "md-utils/estilo.css";

export function EditorMarkdown({ texto, aoMudar }) {
  const caixa = useRef(null);
  const editor = useRef(null);
  const avisar = useRef(aoMudar);
  avisar.current = aoMudar;

  useEffect(() => {
    editor.current = editorMarkdown({ texto, aoMudar: (md) => avisar.current?.(md) });
    caixa.current.replaceChildren(editor.current.elemento);
  }, []);

  // Texto trocado por fora. O que a própria pessoa digitou já está no editor.
  useEffect(() => editor.current.definirTexto(texto), [texto]);

  return <div ref={caixa} />;
}
```

### Opções de `editorMarkdown`

| Opção | O que faz |
|---|---|
| `texto` | O Markdown inicial |
| `rotulo` | O nome do documento, para leitores de tela |
| `modo` | `"visual"` (padrão) ou `"markdown"` |
| `aoMudar(texto)` | A cada mudança de quem escreve |
| `aoSalvar(texto)` | No Ctrl+S |
| `aoTrocarModo(modo)` | Quando a pessoa troca de modo |
| `atalhos` | Botões que acrescentam um item numa seção (veja abaixo) |
| `ajudaMarkdown` | Um elemento mostrado embaixo do modo Markdown |
| `idioma` | `"pt"` (padrão), `"en"`, `"es"` ou `"de"`. `idiomaDe(navigator.language)` escolhe pelo navegador |
| `textos` | Troca frases da tela: `{ "Seção": "Capítulo" }` |

Devolve `elemento` (o editor inteiro), `alternador` e `corpo` (as duas partes dele, para pôr em lugares diferentes), `texto()`, `definirTexto(md)`, `modo()` e `definirModo(modo)`.

Para ter só o modo visual, sem a troca, use `editorVisual`.

#### Atalhos de seção

Um botão que põe o item na seção certa e cria a seção se ela não existir:

```js
atalhos: [
  { rotulo: "+ Tarefa", dica: "Nova tarefa", secao: "Tarefas", tarefa: true },
  { rotulo: "+ Critério", dica: "Novo critério", secao: "Critérios de aceite", prefixo: "CA-" },
]
```

Com `prefixo`, os itens saem numerados (`CA-01: `, `CA-02: `…), e Enter no fim de um cria o próximo.

#### Orientações

Um comentário `<!-- assim -->` no arquivo aparece em cinza para quem edita, some para quem só vê e continua no `.md`. Serve para montar modelos de documento.

### Cores

O tema é preto e branco, e tudo é variável. A lista completa está no começo de `src/estilo.css`:

```css
:root {
  --mdu-destaque: #7c3aed; /* a cor da sua marca */
  --mdu-altura: 500px;
}
```

Claro ou escuro segue o `color-scheme` da página. Para forçar, ponha `data-mdu-tema="escuro"` (ou `"claro"`) num elemento em volta.

## O que ele entende

Títulos, parágrafos, listas (com listas dentro), caixas `[ ]`, tabelas, citações, blocos de código, linha horizontal, negrito, itálico, código e links.

Imagens, notas de rodapé e HTML aparecem como texto, e continuam no arquivo. Links se escrevem como `[texto](endereço)`. O editor não funciona dentro de Shadow DOM.

Precisa de um navegador de 2024 em diante (Chrome 123, Firefox 121, Safari 17.5).

## Mexer no código

Precisa do Node 22 e do Rust.

```bash
npm install
```

Abrir o programa numa pasta:

```bash
npm run app -- exemplos
```

Rodar os testes (o primeiro comando é uma vez só):

```bash
npx playwright install chromium
```

```bash
npm test
```

Edite sempre `src/`. A `dist/` é gerada por `npm run build` e vai junto no commit: é ela que os outros projetos usam e que o Rust embute no programa. `npm run prints` refaz as imagens deste README.

### Publicar uma versão

1. Suba a versão em `package.json` e em `backend/Cargo.toml`, e leve para a `main`.
2. No GitHub, abra **Actions › Publicar release › Run workflow**.

O workflow testa e gera os arquivos no Windows e no Linux, e cria a release com eles.

---

Este editor nasceu no [Crivo](https://github.com/LucasDiasJorge/Crivo).

## Licença

[MIT](LICENSE).
