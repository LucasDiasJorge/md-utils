// Refaz as imagens do README: npm run prints
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
import { rodarPrograma } from "./programa.mjs";

const viagem = await readFile(new URL("../exemplos/viagem.md", import.meta.url), "utf8");
const programa = await rodarPrograma(
  { "viagem.md": viagem, "ideias.md": "# Ideias\n", "receitas/pão.md": "# Pão\n", "receitas/bolo.md": "# Bolo\n" },
  "meus-textos",
);
const navegador = await chromium.launch();
const print = async (nome, { viewport = { width: 1160, height: 760 }, ...opcoes }, fazer) => {
  const p = await navegador.newPage({ deviceScaleFactor: 2, viewport, ...opcoes });
  await p.goto(`${programa.url}/#viagem.md`);
  await p.locator(".mdu-documento h1").waitFor();
  await fazer?.(p);
  await p.screenshot({ path: new URL(`../docs/${nome}.png`, import.meta.url).pathname });
  await p.close();
};

await print("claro", {}, async (p) => {
  await p.locator(".mdu-documento strong").dblclick();
});
await print("escuro", { colorScheme: "dark" });
await print("markdown", {}, (p) => p.getByRole("button", { name: "Markdown" }).click());
await navegador.close();
await programa.fechar();
