# md-utils

Ver e editar Markdown na mesma tela, sem ver a sintaxe. Você escreve no documento já formatado, e o que sai é um `.md` normal.

- **Uma tela só:** clique no texto e escreva. A barra tem seção, negrito, listas, caixas, tabela e código.
- **O arquivo é respeitado:** o que você não editou sai idêntico, com as mesmas linhas vazias, marcadores e comentários.
- **Markdown a um clique:** quem prefere a sintaxe troca de modo sem perder nada. No modo visual, digitar `## ` ou `- ` também formata.
- **Seguro:** nada do Markdown vira HTML na página, e links `javascript:` não funcionam.
- **Sem dependências:** TypeScript puro. Funciona em HTML simples, React, Vue, Tauri, Electron…

## Instalar

```bash
npm install github:LucasDiasJorge/md-utils
```

Use o endereço completo: no npm, o nome `md-utils` é de outro pacote. A pasta `dist/` vem pronta no repositório, então também dá para copiá-la para um projeto sem npm.

## Editar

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

## Só ver

```js
import { renderizarMarkdown } from "md-utils";

document.querySelector("#ver").replaceChildren(renderizarMarkdown("**Olá**"));
```

## React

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

## Opções de `editorMarkdown`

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

### Atalhos de seção

Um botão que põe o item na seção certa e cria a seção se ela não existir:

```js
atalhos: [
  { rotulo: "+ Tarefa", dica: "Nova tarefa", secao: "Tarefas", tarefa: true },
  { rotulo: "+ Critério", dica: "Novo critério", secao: "Critérios de aceite", prefixo: "CA-" },
]
```

Com `prefixo`, os itens saem numerados (`CA-01: `, `CA-02: `…), e Enter no fim de um cria o próximo.

### Orientações

Um comentário `<!-- assim -->` no arquivo aparece em cinza para quem edita, some para quem só vê e continua no `.md`. Serve para montar modelos de documento.

## Visual

Troque as variáveis na sua página. A lista completa está no começo de `src/estilo.css`:

```css
:root {
  --mdu-destaque: #7c3aed;
  --mdu-altura: 500px;
}
```

Claro ou escuro segue o `color-scheme` da página. Para forçar, ponha `data-mdu-tema="escuro"` (ou `"claro"`) num elemento em volta.

## O que ele entende

Títulos, parágrafos, listas (com listas dentro), caixas `[ ]`, tabelas, citações, blocos de código, linha horizontal, negrito, itálico, código e links.

Imagens, notas de rodapé e HTML aparecem como texto, e continuam no arquivo. Links se escrevem como `[texto](endereço)`. O editor não funciona dentro de Shadow DOM.

Precisa de um navegador de 2024 em diante (Chrome 123, Firefox 121, Safari 17.5).

## Mexer no código

```bash
npm install
```

```bash
npm run exemplo
```

```bash
npx playwright install chromium
```

```bash
npm test
```

Edite sempre `src/`. A `dist/` é gerada por `npm run build` e vai junto no commit, porque é ela que os outros projetos usam.

Este editor nasceu no [Crivo](https://github.com/LucasDiasJorge/Crivo).
