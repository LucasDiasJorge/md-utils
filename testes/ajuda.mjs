import { chromium } from "playwright";
import { servir } from "./servidor.mjs";

/** Abre a página de testes, com atalhos para montar o editor, pôr o cursor e ler o Markdown. */
export async function abrir(opcoesDaPagina = {}) {
  const { servidor, url } = await servir();
  const navegador = await chromium.launch();
  const p = await (await navegador.newContext({ viewport: { width: 1100, height: 900 }, ...opcoesDaPagina })).newPage();
  p.setDefaultTimeout(3000);
  const erros = [];
  p.on("pageerror", (e) => erros.push(String(e)));
  p.on("console", (m) => m.type() === "error" && !m.text().includes("404") && erros.push(m.text()));
  await p.goto(`${url}/testes/pagina.html`);

  return {
    p,
    url,
    erros,
    fim: async () => {
      await navegador.close();
      servidor.close();
    },
    /** Monta um editor novo; `mudancas`, `salvos` e `modos` guardam os avisos. */
    por: (md, opcoes = {}) =>
      p.evaluate(
        async ([texto, opcoes]) => {
          const { editorMarkdown } = await import("/dist/index.js");
          Object.assign(window, { mudancas: [], salvos: [], modos: [] });
          window.editor = editorMarkdown({
            texto,
            atalhos: [
              { rotulo: "+ Critério", dica: "Novo critério", secao: "Critérios de aceite", prefixo: "CA-", ajuda: "Dado…, quando…, então…" },
              { rotulo: "+ Pergunta", dica: "Nova pergunta", secao: "Perguntas em aberto", tarefa: true },
            ],
            aoMudar: (md) => mudancas.push(md),
            aoSalvar: (md) => salvos.push(md),
            aoTrocarModo: (m) => modos.push(m),
            ...opcoes,
          });
          document.body.replaceChildren(editor.elemento);
        },
        [md, opcoes],
      ),
    md: () => p.evaluate(() => editor.texto()),
    /** Põe o cursor no fim (ou no início) do texto, ou o seleciona. */
    em: (texto, onde = "fim") =>
      p.evaluate(
        ([texto, onde]) => {
          const raiz = document.querySelector(".mdu-documento");
          raiz.focus();
          const nos = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
          while (nos.nextNode()) {
            const no = nos.currentNode;
            const i = no.nodeValue.indexOf(texto);
            if (i < 0) continue;
            const fim = i + texto.length;
            if (onde === "sel") getSelection().setBaseAndExtent(no, i, no, fim);
            else getSelection().collapse(no, onde === "fim" ? fim : i);
            return;
          }
          throw Error(`não achei ${texto}`);
        },
        [texto, onde],
      ),
    botao: (nome) => p.locator(".mdu-barra button", { hasText: nome }).first().click(),
    /** Seleciona do começo de um elemento ao caractere `ate` de outro. */
    selecionar: (seletor, a, de, b, ate) =>
      p.evaluate(
        ([seletor, a, de, b, ate]) => {
          document.querySelector(".mdu-documento").focus();
          const els = document.querySelectorAll(`.mdu-documento ${seletor}`);
          getSelection().setBaseAndExtent(els[a].firstChild, de, els[b].firstChild, ate);
        },
        [seletor, a, de, b, ate],
      ),
    colar: (texto) =>
      p.evaluate((texto) => {
        const dados = new DataTransfer();
        dados.setData("text/plain", texto);
        dados.setData("text/html", `<b>${texto}</b><img src=x onerror="window.invadiu=1">`);
        getSelection().anchorNode.parentElement.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dados, bubbles: true, cancelable: true }));
      }, texto),
  };
}
