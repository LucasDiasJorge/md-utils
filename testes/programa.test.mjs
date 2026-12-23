// O programa inteiro: o servidor em Rust, a página e os arquivos no disco.
import assert from "node:assert/strict";
import { readFile, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { after, before, beforeEach, test } from "node:test";
import { chromium } from "playwright";
import { rodarPrograma } from "./programa.mjs";

let navegador, programa, p, erros;
before(async () => (navegador = await chromium.launch()));
after(() => navegador.close());

beforeEach(async (t) => {
  programa = await rodarPrograma({ "README.md": "# Início\n", "docs/visão.md": "- um\n* dois\n\n\n\nfim\r\n" });
  p = await navegador.newPage();
  p.setDefaultTimeout(3000);
  erros = [];
  p.on("pageerror", (e) => erros.push(String(e)));
  // As respostas 4xx esperadas também aparecem no console.
  p.on("console", (m) => m.type() === "error" && !m.text().includes("Failed to load resource") && erros.push(m.text()));
  await p.goto(programa.url);
  t.after(async () => {
    await p.close();
    await programa.fechar();
    assert.deepEqual(erros, []);
  });
});

const disco = (caminho) => readFile(join(programa.pasta, caminho), "utf8");
const situacao = (texto) => p.locator("#situacao", { hasText: new RegExp(`^${texto}$`) }).waitFor();
const escrever = async (texto) => {
  await p.locator(".mdu-documento > :first-child").click();
  await p.keyboard.press("End");
  await p.keyboard.type(texto);
};

test("abre o README e salva sozinho", async () => {
  await p.locator(".mdu-documento h1", { hasText: "Início" }).waitFor();
  await escrever(" é ação");
  await situacao("salvo");
  assert.equal(await disco("README.md"), "# Início é ação\n");
});

test("trocar de documento salva antes, e só muda o que foi editado", async () => {
  await escrever("!");
  await p.getByRole("button", { name: "visão.md" }).click();
  await p.locator(".mdu-documento li", { hasText: "um" }).waitFor();
  assert.equal(await disco("README.md"), "# Início!\n");
  assert.equal(await disco("docs/visão.md"), "- um\n* dois\n\n\n\nfim\r\n");
  await p.reload();
  await p.locator("#nome", { hasText: "docs/visão.md" }).waitFor();
});

test("mudou no disco: pergunta antes de escrever por cima", async () => {
  await p.locator(".mdu-documento h1").waitFor();
  await writeFile(join(programa.pasta, "README.md"), "# De fora\n");
  await escrever("!");
  await p.getByRole("button", { name: "Ficar com o meu texto" }).waitFor();
  assert.equal(await disco("README.md"), "# De fora\n");
  await p.getByRole("button", { name: "Abrir o do disco" }).click();
  await p.locator(".mdu-documento h1", { hasText: "De fora" }).waitFor();

  await writeFile(join(programa.pasta, "README.md"), "# De fora 2\n");
  await escrever("?");
  await p.getByRole("button", { name: "Ficar com o meu texto" }).click();
  await situacao("salvo");
  assert.equal(await disco("README.md"), "# De fora?\n");
});

test("apagado no disco: cria de novo com o texto da tela", async () => {
  await p.locator(".mdu-documento h1").waitFor();
  await unlink(join(programa.pasta, "README.md"));
  await escrever("!");
  await p.getByRole("button", { name: "Criar de novo" }).click();
  await situacao("salvo");
  assert.equal(await disco("README.md"), "# Início!\n");
});

test("cria um documento, sem repetir nome nem sair da pasta", async () => {
  const nome = p.getByLabel("Nome do novo documento");
  await nome.fill("notas/ideia");
  await nome.press("Enter");
  await p.locator("#nome", { hasText: "notas/ideia.md" }).waitFor();
  await p.locator(".mdu-documento").click();
  await p.keyboard.type("## Um");
  await situacao("salvo");
  assert.match(await disco("notas/ideia.md"), /^## Um\n?$/);
  await nome.fill("README.md");
  await nome.press("Enter");
  await p.locator("#aviso", { hasText: "já existe" }).waitFor();
  await nome.fill("../fora.md");
  await nome.press("Enter");
  await p.locator("#aviso", { hasText: "não é um .md desta pasta" }).waitFor();
});

test("procura na lista", async () => {
  await p.getByLabel("Procurar documento").fill("VIS");
  assert.deepEqual(await p.locator("#lista button").allInnerTexts(), ["visão.md\ndocs"]);
});
