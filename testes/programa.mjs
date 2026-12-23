import { spawn } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** Roda o programa em Rust numa pasta temporária com estes arquivos (`{ "a.md": "texto" }`). */
export async function rodarPrograma(arquivos, nome = "documentos") {
  const base = await mkdtemp(join(tmpdir(), "md-utils-"));
  const pasta = join(base, nome);
  await mkdir(pasta);
  for (const [caminho, texto] of Object.entries(arquivos)) {
    await mkdir(dirname(join(pasta, caminho)), { recursive: true });
    await writeFile(join(pasta, caminho), texto);
  }
  const executavel = fileURLToPath(new URL(`../backend/target/debug/md-utils${process.platform === "win32" ? ".exe" : ""}`, import.meta.url));
  const programa = spawn(executavel, [pasta, "--porta", "0", "--sem-abrir"], { stdio: ["ignore", "pipe", "inherit"] });
  const url = await new Promise((achou, falhou) => {
    programa.on("error", falhou);
    programa.on("exit", (codigo) => falhou(new Error(`o programa fechou (${codigo})`)));
    programa.stdout.on("data", (dados) => achou(/http:\S+/.exec(String(dados))[0]));
  });
  return {
    url,
    pasta,
    fechar: async () => {
      programa.removeAllListeners("exit").kill();
      await rm(base, { recursive: true });
    },
  };
}
