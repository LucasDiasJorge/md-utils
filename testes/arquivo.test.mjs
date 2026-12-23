// O arquivo: abrir e escrever sem editar não muda nada, e o que se edita relê igual.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, test } from "node:test";
import { abrir } from "./ajuda.mjs";
import { CHEIO, documentos, sorteio } from "./documentos.mjs";

let a;
before(async () => (a = await abrir()));
after(() => a.fim());

test("abrir e escrever de volta dá o mesmo arquivo", async () => {
  const leiame = await readFile(new URL("../README.md", import.meta.url), "utf8");
  const ruins = await a.p.evaluate(
    async (docs) => {
      const { carregarMarkdown, escreverMarkdown } = await import("/dist/markdown-escrever.js");
      const { renderizarMarkdown } = await import("/dist/index.js");
      return docs
        .map((md) => {
          const raiz = document.createElement("div");
          carregarMarkdown(raiz, md);
          renderizarMarkdown(md); // não pode travar nem dar erro
          return { md, saiu: escreverMarkdown(raiz) };
        })
        .filter((d) => d.md !== d.saiu);
    },
    [leiame, CHEIO, ...documentos(4000)],
  );
  assert.deepEqual(ruins, []);
});

test("teclas e botões ao acaso: sem erros, e o que se escreve relê igual", async () => {
  const TECLAS = ["Enter", "Enter", "Backspace", "Backspace", "Delete", "Tab", "Shift+Tab", "ArrowUp", "ArrowDown", "ArrowLeft", "Home", "End"];
  TECLAS.push("Control+z", "Control+y", "Control+b", "Shift+ArrowDown", "Shift+ArrowUp", "Shift+Enter", "Control+Enter");
  const TEXTOS = ["a", "- ", "## ", "`c`", "**n**", "[ ] ", "1. ", "> ", "```", "fim. ", "|", "* "];
  const sortear = sorteio(Number(process.env.SEMENTE ?? 33));
  for (let rodada = 0; rodada < Number(process.env.RODADAS ?? 40); rodada++) {
    await a.por(CHEIO);
    const feito = [];
    await a.p.evaluate((i) => {
      const raiz = document.querySelector(".mdu-documento");
      raiz.focus();
      const nos = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
      const lista = [];
      while (nos.nextNode()) lista.push(nos.currentNode);
      const no = lista[i % lista.length];
      getSelection().collapse(no, no.length >> 1);
    }, sortear(999));
    for (let i = 0; i < 25; i++) {
      const que = sortear(10);
      if (que < 5) {
        feito.push(TECLAS[sortear(TECLAS.length)]);
        await a.p.keyboard.press(feito.at(-1));
      } else if (que < 8) {
        feito.push(TEXTOS[sortear(TEXTOS.length)]);
        await a.p.keyboard.type(feito.at(-1));
      } else {
        const n = sortear(16);
        feito.push(`botão ${n}`);
        await a.p.evaluate((n) => {
          const botoes = [...document.querySelectorAll(".mdu-barra button")].filter((b) => b.offsetParent && !b.disabled);
          botoes[n % botoes.length].click();
        }, n);
      }
    }
    const r = await a.p.evaluate(async () => {
      const m = await import("/dist/markdown-escrever.js");
      const raiz = document.querySelector(".mdu-documento");
      const md = m.escreverMarkdown(raiz);
      const relido = document.createElement("div");
      m.carregarMarkdown(relido, md);
      const letras = (el) => m.textoPuro(el).replace(/[\s*_`|#>\[\]x.\d-]/g, "");
      return { antes: letras(raiz), depois: letras(relido), torto: !!raiz.querySelector("p p,p ul,h2 p,li>li") };
    });
    assert.deepEqual(a.erros, [], feito.join(" ¦ "));
    assert.equal(r.depois, r.antes, feito.join(" ¦ "));
    assert.equal(r.torto, false, feito.join(" ¦ "));
  }
});

test("ver: links seguros navegam, os outros ficam como texto", async () => {
  const r = await a.p.evaluate(async () => {
    const { renderizarMarkdown } = await import("/dist/index.js");
    const el = renderizarMarkdown(
      "[a](https://x.dev) [b](javascript:alert(1)) [c](#d) [e](data:text/html,x) [f](docs/x.md) [**g**](mailto:a@b.c) <img src=x onerror=alert(1)>\n<!-- some -->\n",
    );
    return {
      links: [...el.querySelectorAll("a")].map((l) => [l.innerHTML, l.getAttribute("href"), l.target]),
      img: el.querySelectorAll("img").length,
      texto: el.textContent,
    };
  });
  assert.deepEqual(r.links, [
    ["a", "https://x.dev", "_blank"],
    ["c", "#d", ""],
    ["f", "docs/x.md", "_blank"],
    ["<strong>g</strong>", "mailto:a@b.c", "_blank"],
  ]);
  assert.equal(r.img, 0);
  assert.doesNotMatch(r.texto, /some/);
});
