// O editor em uso: teclado, mouse e botões de verdade, num navegador de verdade.
import assert from "node:assert/strict";
import { after, afterEach, before, test } from "node:test";
import { abrir } from "./ajuda.mjs";

const modelo = `# Login

## Objetivo
<!-- O problema e o resultado esperado, em 2 ou 3 frases. -->

## Contexto
<!-- Opcional. -->

## Critérios de aceite
<!-- Um por linha: - CA-01: Dado <situação>, quando <ação>, então <resultado> -->
- CA-01: 

## Fora do escopo
<!-- O que NÃO será feito. -->
- 

## Perguntas em aberto
<!-- - [ ] pergunta sem resposta   ·   - [x] pergunta respondida → resposta -->

## Plano
<!-- Preenchido depois. -->
`;

let a, p, k;
before(async () => {
  a = await abrir();
  p = a.p;
  k = p.keyboard;
});
after(() => a.fim());
afterEach(() => assert.deepEqual(a.erros.splice(0), [], "erros na página"));

/** Abre `md`, faz `acao` e confere o Markdown que sai. */
const caso = (nome, md, acao, esperado) =>
  test(nome, async () => {
    await a.por(md);
    await acao();
    assert.equal(await a.md(), esperado);
  });

caso("modelo intacto", modelo, async () => {}, modelo);
caso(
  "objetivo no lugar vazio",
  modelo,
  async () => {
    await p.locator(".mdu-documento p[data-ajuda]").first().click();
    await k.type("Entrar com Google.");
  },
  modelo.replace("2 ou 3 frases. -->\n", "2 ou 3 frases. -->\nEntrar com Google.\n"),
);
caso(
  "critério: preenche o vazio e Enter numera",
  modelo,
  async () => {
    await a.botao("+ Critério");
    await k.type("Dado a, quando b, então c");
    await k.press("Enter");
    await k.type("Dado d");
  },
  modelo.replace("- CA-01: \n", "- CA-01: Dado a, quando b, então c\n- CA-02: Dado d\n"),
);
caso(
  "critério: Enter duas vezes sai da lista",
  modelo,
  async () => {
    await a.botao("+ Critério");
    await k.type("x");
    await k.press("Enter");
    await k.press("Enter");
    await k.type("nota");
  },
  modelo.replace("- CA-01: \n", "- CA-01: x\n\nnota\n"),
);
caso(
  "+ Pergunta em seção vazia",
  modelo,
  async () => {
    await a.botao("+ Pergunta");
    await k.type("Qual escopo?");
    await k.press("Enter");
    await k.type("E 2FA?");
  },
  modelo.replace("resposta -->\n", "resposta -->\n- [ ] Qual escopo?\n- [ ] E 2FA?\n"),
);
caso(
  "+ Critério cria a seção que falta",
  "# T\n",
  async () => {
    await a.botao("+ Critério");
    await k.type("ok");
  },
  "# T\n\n## Critérios de aceite\n- CA-01: ok\n",
);
caso(
  "marcar caixa",
  "## P\n- [ ] a\n- [ ] b\n",
  async () => {
    const b = await p.locator(".mdu-documento li.mdu-tarefa").nth(1).boundingBox();
    await p.mouse.click(b.x + 8, b.y + 10);
  },
  "## P\n- [ ] a\n- [x] b\n",
);
caso(
  "Ctrl+Enter marca",
  "- [ ] a\n",
  async () => {
    await a.em("a");
    await k.press("Control+Enter");
  },
  "- [x] a\n",
);
caso(
  "editar só um item preserva o resto",
  "# T\n\n\n* um\n* dois\n\n\n|a|b|\n|:-|-:|\n|1|2|\n",
  async () => {
    await a.em("um");
    await k.type("!");
  },
  "# T\n\n\n* um!\n* dois\n\n\n|a|b|\n|:-|-:|\n|1|2|\n",
);
caso(
  "atalhos: seção, lista, caixa",
  "",
  async () => {
    await p.locator(".mdu-documento").click();
    await k.type("# Título");
    await k.press("Enter");
    await k.type("## Objetivo");
    await k.press("Enter");
    await k.type("texto");
    await k.press("Enter");
    await k.type("- a");
    await k.press("Enter");
    await k.type("b");
    await k.press("Enter");
    await k.press("Enter");
    await k.type("[ ] q");
  },
  "# Título\n\n## Objetivo\ntexto\n\n- a\n- b\n- [ ] q\n",
);
caso(
  "inline digitado",
  "x",
  async () => {
    await a.em("x");
    await k.type(" `cod` e **forte** e *it* fim nome_da_var");
  },
  "x `cod` e **forte** e *it* fim nome_da_var",
);
caso(
  "Ctrl+B",
  "um dois tres\n",
  async () => {
    await a.em("dois", "sel");
    await k.press("Control+b");
  },
  "um **dois** tres\n",
);
caso(
  "Ctrl+B tira",
  "um **dois** tres\n",
  async () => {
    await a.em("dois", "sel");
    await k.press("Control+b");
  },
  "um dois tres\n",
);
caso(
  "Ctrl+I em negrito",
  "um **dois tres**\n",
  async () => {
    await a.em("tres", "sel");
    await k.press("Control+i");
  },
  "um **dois _tres_**\n",
);
caso(
  "código põe",
  "um dois tres\n",
  async () => {
    await a.em("dois", "sel");
    await a.botao("</>");
  },
  "um `dois` tres\n",
);
caso(
  "código tira",
  "um `dois` tres\n",
  async () => {
    await a.em("dois", "sel");
    await a.botao("</>");
  },
  "um dois tres\n",
);
caso(
  "Enter no meio do parágrafo",
  "aaa bbb\n\nccc\n",
  async () => {
    await a.em("aaa");
    await k.press("Enter");
  },
  "aaa\n\nbbb\n\nccc\n",
);
caso(
  "Enter em título",
  "## Sec\n\ntexto\n",
  async () => {
    await a.em("Sec");
    await k.press("Enter");
    await k.type("novo");
  },
  "## Sec\nnovo\n\ntexto\n",
);
caso(
  "Shift+Enter",
  "aaa\n",
  async () => {
    await a.em("aaa");
    await k.press("Shift+Enter");
    await k.type("b");
  },
  "aaa\nb\n",
);
caso(
  "Backspace junta parágrafos",
  "aaa\n\nbbb\n",
  async () => {
    await a.em("bbb", "ini");
    await k.press("Backspace");
    await k.type("-");
  },
  "aaa-bbb\n",
);
caso(
  "Backspace tira item da lista",
  "- a\n- b\n- c\n",
  async () => {
    await a.em("b", "ini");
    await k.press("Backspace");
  },
  "- a\n\nb\n\n- c\n",
);
caso(
  "Backspace não apaga dica",
  "## O\n<!-- dica -->\n\n## X\n",
  async () => {
    await p.locator(".mdu-documento p").first().click();
    await k.press("Backspace");
    await k.press("Backspace");
  },
  "## O\n<!-- dica -->\n\n## X\n",
);
caso(
  "Tab e Shift+Tab",
  "- a\n- b\n- c\n",
  async () => {
    await a.em("b");
    await k.press("Tab");
    await a.em("c");
    await k.press("Tab");
    await k.press("Shift+Tab");
  },
  "- a\n  - b\n- c\n",
);
caso(
  "Numerada no meio renumera",
  "1. a\n2. b\n3. c\n",
  async () => {
    await a.em("a");
    await k.press("Enter");
    await k.type("n");
  },
  "1. a\n2. n\n3. b\n4. c\n",
);
caso(
  "Lista ligar/desligar",
  "a\n\nb\n",
  async () => {
    await a.selecionar("p", 0, 0, 1, 1);
    await a.botao("• Lista");
  },
  "- a\n- b\n",
);
caso(
  "Lista desligar",
  "- a\n- b\n",
  async () => {
    await a.selecionar("li", 0, 0, 1, 1);
    await a.botao("• Lista");
  },
  "a\n\nb\n",
);
caso(
  "Lista vira numerada",
  "- a\n- b\n",
  async () => {
    await a.em("a");
    await a.botao("1. Lista");
  },
  "1. a\n2. b\n",
);
caso(
  "Texto vira seção e volta",
  "a\n\nb\n",
  async () => {
    await a.em("a");
    await a.botao("Seção");
  },
  "## a\nb\n",
);
caso(
  "Tabela nova",
  "a\n",
  async () => {
    await a.em("a");
    await a.botao("Tabela");
    await k.type("Arq");
    await k.press("Tab");
    await k.type("Mud|x");
    await k.press("Tab");
    await k.type("1");
    await k.press("Tab");
    await k.type("2");
    await k.press("Tab");
    await k.type("3");
  },
  "a\n\n| Arq | Mud\\|x |\n|---|---|\n| 1 | 2 |\n| 3 |  |\n",
);
caso(
  "Tabela: +linha +coluna",
  "| a | b |\n|:--|--:|\n| 1 | 2 |\n",
  async () => {
    await a.em("1");
    await a.botao("+ linha");
    await k.type("n");
  },
  "| a | b |\n|:--|--:|\n| 1 | 2 |\n| n |  |\n",
);
caso(
  "Tabela: +coluna",
  "| a | b |\n|---|---|\n| 1 | 2 |\n",
  async () => {
    await a.em("b");
    await a.botao("+ coluna");
    await k.type("c");
  },
  "| a | b | c |\n|---|---|---|\n| 1 | 2 |  |\n",
);
caso(
  "Tabela: -linha",
  "| a | b |\n|---|---|\n| 1 | 2 |\n| 3 | 4 |\n",
  async () => {
    await a.em("1");
    await a.botao("− linha");
  },
  "| a | b |\n|---|---|\n| 3 | 4 |\n",
);
caso(
  "Tabela: -coluna",
  "| a | b |\n|---|---|\n| 1 | 2 |\n",
  async () => {
    await a.em("1");
    await a.botao("− coluna");
  },
  "| b |\n|---|\n| 2 |\n",
);
caso(
  "Tabela: Enter cria linha; Texto sai",
  "| a |\n|---|\n| 1 |\n",
  async () => {
    await a.em("1");
    await k.press("Enter");
    await k.type("2");
    await a.botao("Texto");
    await k.type("fim");
  },
  "| a |\n|---|\n| 1 |\n| 2 |\n\nfim\n",
);
caso(
  "Bloco de código",
  "",
  async () => {
    await p.locator(".mdu-documento").click();
    await k.type("```js");
    await k.press("Enter");
    await k.type("a");
    await k.press("Enter");
    await k.type("- b");
    await k.press("Enter");
    await k.press("Enter");
    await k.press("Enter");
    await k.type("fora");
  },
  "```js\na\n- b\n```\n\nfora\n",
);
caso(
  "Código: digitar no meio",
  "```\nab\ncd\n```\n",
  async () => {
    await a.em("ab");
    await k.press("Enter");
    await k.type("x");
  },
  "```\nab\nx\ncd\n```\n",
);
caso(
  "desfazer/refazer",
  "um\n",
  async () => {
    await a.em("um");
    await k.type("!");
    await k.press("Enter");
    await k.type("dois");
    await k.press("Control+z");
    await k.press("Control+z");
  },
  "um!\n",
);
caso(
  "desfazer tudo",
  "um\n\n\n\ndois\n",
  async () => {
    await a.em("um");
    await k.type("!");
    await a.botao("Seção");
    for (let i = 0; i < 5; i++) await k.press("Control+z");
  },
  "um\n\n\n\ndois\n",
);
caso(
  "refazer",
  "um\n",
  async () => {
    await a.em("um");
    await k.type("!");
    await k.press("Control+z");
    await k.press("Control+y");
    await k.type("?");
  },
  "um!?\n",
);
caso(
  "colar uma linha",
  "aa bb\n",
  async () => {
    await a.em("aa");
    await a.colar(" **x** <img src=x onerror=alert(1)>");
    await k.type("!");
  },
  "aa **x** <img src=x onerror=alert(1)>! bb\n",
);
caso(
  "colar blocos",
  "aa\n\nfim\n",
  async () => {
    await a.em("aa");
    await a.colar("## S\n- 1\n- 2");
    await k.type("!");
  },
  "aa\n\n## S\n- 1\n- 2!\n\nfim\n",
);
caso(
  "colar itens na lista",
  "- a\n- z\n",
  async () => {
    await a.em("a");
    await a.colar("- 1\n- 2");
  },
  "- a\n- 1\n- 2\n- z\n",
);
caso(
  "copiar vira Markdown",
  "- a **b**\n- c\n",
  async () => {
    await p.locator(".mdu-documento").click();
    await p.evaluate(() => {
      const l = document.querySelectorAll(".mdu-documento li");
      getSelection().setBaseAndExtent(l[0].firstChild, 0, l[1].firstChild, 1);
      const d = new DataTransfer();
      l[0].dispatchEvent(new ClipboardEvent("copy", { clipboardData: d, bubbles: true, cancelable: true }));
      window.copiado = d.getData("text/plain");
    });
    const c = await p.evaluate(() => copiado);
    if (c !== "- a **b**\n- c") throw Error("copiou " + c);
  },
  "- a **b**\n- c\n",
);
caso(
  "apagar seleção entre blocos",
  "aaa\n\nbbb\n\nccc\n",
  async () => {
    await a.selecionar("p", 0, 1, 2, 2);
    await k.press("Delete");
  },
  "ac\n",
);
caso(
  "selecionar tudo e apagar",
  "# T\n\n- a\n",
  async () => {
    await a.em("a");
    await k.press("Control+a");
    await k.press("Backspace");
    await k.type("novo");
  },
  "# novo\n",
);
caso(
  "CRLF",
  "a\r\n\r\n- b\r\n",
  async () => {
    await a.em("b");
    await k.type("!");
  },
  "a\r\n\r\n- b!\r\n",
);
caso(
  "critérios soltos em linhas",
  "CA-01: a\nCA-02: b\n",
  async () => {
    await a.em("CA-01: a");
    await k.type("!");
  },
  "CA-01: a!\nCA-02: b\n",
);

caso(
  "desfazer a primeira mudança devolve o cursor ao lugar",
  "um dois\n",
  async () => {
    await a.em("dois");
    await p.waitForTimeout(50); // o navegador avisa a seleção logo depois
    await k.type("!");
    await k.press("Control+z");
    await k.type("?");
  },
  "um dois?\n",
);

test("aoMudar avisa com o texto novo, e só quando muda", async () => {
  await a.por("um\n");
  await a.em("um");
  await k.press("ArrowLeft");
  assert.deepEqual(await p.evaluate(() => mudancas), []);
  await k.press("End");
  await k.type("!");
  assert.deepEqual(await p.evaluate(() => mudancas), ["um!\n"]);
});

test("trocar de modo leva o texto junto", async () => {
  await a.por("- a\n");
  await a.em("a");
  await k.type("b");
  await p.getByRole("button", { name: "Markdown" }).click();
  assert.equal(await p.locator(".mdu-fonte").inputValue(), "- ab\n");
  await p.locator(".mdu-fonte").fill("- ab\n- c\n");
  await p.getByRole("button", { name: "Visual" }).click();
  assert.equal(await a.md(), "- ab\n- c\n");
  assert.equal(await p.locator(".mdu-documento li").count(), 2);
  assert.deepEqual(await p.evaluate(() => [mudancas.at(-1), ...modos]), ["- ab\n- c\n", "markdown", "visual"]);
});

test("o modo Markdown não troca CRLF por LF", async () => {
  await a.por("a\r\n\r\nb\r\n", { modo: "markdown" });
  assert.equal(await a.md(), "a\r\n\r\nb\r\n");
  await p.locator(".mdu-fonte").press("Control+End");
  await k.type("c");
  assert.equal(await a.md(), "a\r\n\r\nb\r\nc");
});

test("Ctrl+S chama aoSalvar nos dois modos", async () => {
  await a.por("x\n");
  await a.em("x");
  await k.type("y");
  await k.press("Control+s");
  await p.evaluate(() => editor.definirModo("markdown"));
  await p.locator(".mdu-fonte").press("Control+s");
  assert.deepEqual(await p.evaluate(() => salvos), ["xy\n", "xy\n"]);
});

test("definirTexto troca o documento, sem avisar e sem voltar no desfazer", async () => {
  await a.por("um\n");
  await a.em("um");
  await k.type("!");
  await p.evaluate(() => (mudancas.splice(0), editor.definirTexto("# outro\n")));
  await a.em("outro");
  await k.press("Control+z");
  assert.equal(await a.md(), "# outro\n");
  assert.deepEqual(await p.evaluate(() => mudancas), []);
});

test("dois editores na página não se misturam", async () => {
  await a.por("um\n");
  await p.evaluate(async () => {
    const { editorMarkdown } = await import("/dist/index.js");
    window.outro = editorMarkdown({ texto: "dois\n" });
    document.body.append(outro.elemento);
  });
  await p.locator(".mdu-documento").nth(1).click();
  await k.press("End");
  await k.type("!");
  await p.locator(".mdu-visual").nth(0).getByRole("button", { name: "Título de seção" }).click();
  assert.deepEqual(await p.evaluate(() => [editor.texto(), outro.texto()]), ["## um\n", "dois!\n"]);
});

test("numera com qualquer prefixo", async () => {
  await a.por("## Requisitos\n- RF.07: a\n", { atalhos: [{ rotulo: "+ Requisito", dica: "Novo", secao: "requisitos", prefixo: "RF." }] });
  await a.botao("+ Requisito");
  await k.type("b");
  await k.press("Enter");
  await k.type("c");
  assert.equal(await a.md(), "## Requisitos\n- RF.07: a\n- RF.08: b\n- RF.09: c\n");
});

test("idioma e textos trocados", async () => {
  await a.por("", { idioma: "en", textos: { Texto: "Body" }, atalhos: [] });
  const barra = await p.locator(".mdu-barra").innerText();
  assert.match(barra, /Body/);
  assert.match(barra, /Section/);
  assert.equal(await p.locator("[data-ajuda]").getAttribute("data-ajuda"), "Write here…");
});

test("nada do que foi colado virou código na página", async () => {
  assert.equal(await p.evaluate(() => window.invadiu), undefined);
});
