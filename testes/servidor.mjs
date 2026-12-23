// Um servidor de arquivos para os testes e o exemplo: node testes/servidor.mjs [porta]
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".md": "text/plain; charset=utf-8" };

export function servir(porta = 0) {
  const servidor = createServer(async (pedido, resposta) => {
    const caminho = normalize(decodeURIComponent(new URL(pedido.url, "http://x").pathname));
    if (caminho === "/") return resposta.writeHead(302, { location: "/exemplos/index.html" }).end();
    try {
      const corpo = await readFile(join(RAIZ, caminho));
      resposta.setHeader("content-type", TIPOS[extname(caminho)] ?? "text/html; charset=utf-8");
      resposta.end(corpo);
    } catch {
      resposta.statusCode = 404;
      resposta.end();
    }
  });
  return new Promise((pronto) => servidor.listen(porta, "127.0.0.1", () => pronto({ servidor, url: `http://127.0.0.1:${servidor.address().port}` })));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(`Exemplo em ${(await servir(Number(process.argv[2] ?? 4173))).url}`);
