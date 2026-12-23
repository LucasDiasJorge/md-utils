/**
 * A página do comando `md-utils`: escolhe um documento, edita e salva sozinha.
 * Os arquivos ficam com o backend em Rust (backend/src/servidor.rs).
 */

import { h } from "../dom.js";
import { type EditorMarkdown, editorMarkdown, type ModoEditor } from "../editor.js";

interface Documento {
  caminho: string;
  texto: string;
  versao: string;
}

/** O documento aberto. `salvo` é o texto que está no disco, até onde sabemos. */
interface Aberto {
  caminho: string;
  versao: string;
  salvo: string;
  editor: EditorMarkdown;
  /** Mudou no disco: nada é salvo até a pessoa escolher o que fica. */
  emConflito: boolean;
}

class ErroDaApi extends Error {
  constructor(
    readonly codigo: number,
    mensagem: string,
  ) {
    super(mensagem);
  }
}

async function pedir<T>(metodo: string, rota: string, corpo?: unknown): Promise<T> {
  let resposta: Response;
  try {
    resposta = await fetch(rota, { method: metodo, body: corpo === undefined ? null : JSON.stringify(corpo) });
  } catch {
    throw new ErroDaApi(0, "O md-utils não responde. Ele ainda está aberto no terminal?");
  }
  const dados = await resposta.json();
  if (!resposta.ok) throw new ErroDaApi(resposta.status, dados.erro);
  return dados as T;
}

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const situacao = (texto: string) => (el("situacao").textContent = texto);
const mensagem = (e: unknown) => (e instanceof Error ? e.message : String(e));

let documentos: string[] = [];
let aberto: Aberto | null = null;
let modo: ModoEditor = "visual";
let espera = 0;

function avisar(texto: string, ...botoes: [string, () => void][]) {
  el("aviso").hidden = !texto;
  el("aviso").replaceChildren(h("span", null, texto), ...botoes.map(([rotulo, onclick]) => h("button", { type: "button", onclick }, rotulo)));
}

// --- Salvar --------------------------------------------------------------------

/** Um salvamento por vez: o seguinte precisa da versão que o anterior devolve. */
let fila: Promise<boolean> = Promise.resolve(true);

/** Salva o que falta. `false` se não deu (o aviso já está na tela). */
function salvar(): Promise<boolean> {
  clearTimeout(espera);
  return (fila = fila.then(salvarAgora));
}

async function salvarAgora(): Promise<boolean> {
  const doc = aberto;
  if (!doc) return true;
  const texto = doc.editor.texto();
  if (texto === doc.salvo) {
    if (el("situacao").textContent === "editando…") situacao("salvo"); // desfez o que tinha mudado
    return true;
  }
  if (doc.emConflito) return false;
  situacao("salvando…");
  try {
    const { versao } = await pedir<{ versao: string }>("PUT", "/api/documento", { caminho: doc.caminho, texto, versao: doc.versao });
    doc.versao = versao;
    doc.salvo = texto;
    avisar("");
    situacao(doc.editor.texto() === texto ? "salvo" : "editando…");
    return true;
  } catch (e) {
    situacao("não salvo");
    if (e instanceof ErroDaApi && e.codigo === 409) {
      doc.emConflito = true;
      avisar(
        "Este arquivo mudou no disco enquanto você editava.",
        ["Ficar com o meu texto", () => void ficarComOMeu(doc)],
        ["Abrir o do disco", () => void abrir(doc.caminho, true)],
      );
    } else if (e instanceof ErroDaApi && e.codigo === 404) {
      avisar("Este arquivo foi apagado ou mudou de nome.", ["Criar de novo", () => void criarDeNovo(doc)], ["Descartar", () => void recomecar()]);
    } else avisar(`Não consegui salvar. ${mensagem(e)}`, ["Tentar de novo", () => void salvar()]);
    return false;
  }
}

async function criarDeNovo(doc: Aberto) {
  try {
    const criado = await pedir<Documento>("POST", "/api/documento", { caminho: doc.caminho, texto: doc.editor.texto() });
    doc.versao = criado.versao;
    doc.salvo = criado.texto;
    avisar("");
    situacao("salvo");
    await salvar();
  } catch (e) {
    avisar(mensagem(e), ["Tentar de novo", () => void criarDeNovo(doc)]);
  }
}

/** Fecha o documento sem salvar e volta à lista. */
async function recomecar() {
  aberto = null;
  document.title = "md-utils";
  for (const id of ["nome", "modos", "documento"]) el(id).replaceChildren();
  situacao("");
  avisar("");
  await carregarLista().catch((e) => avisar(mensagem(e)));
}

async function ficarComOMeu(doc: Aberto) {
  try {
    // Pega a versão de agora: se mudar mais uma vez no meio, o aviso volta.
    doc.versao = (await pedir<Documento>("GET", rotaDe(doc.caminho))).versao;
    doc.emConflito = false;
    await salvar();
  } catch (e) {
    avisar(`Não consegui salvar. ${mensagem(e)}`, ["Tentar de novo", () => void ficarComOMeu(doc)]);
  }
}

const mudou = () => {
  if (aberto?.emConflito) return;
  situacao("editando…");
  clearTimeout(espera);
  espera = window.setTimeout(() => void salvar(), 700);
};

// --- Abrir ---------------------------------------------------------------------

const rotaDe = (caminho: string) => `/api/documento?caminho=${encodeURIComponent(caminho)}`;
/** Conta os pedidos de abrir: se a pessoa clicou em outro no meio, vale o último. */
let pedidoDeAbrir = 0;

async function abrir(caminho: string, descartar = false) {
  const este = ++pedidoDeAbrir;
  if (!descartar && !(await salvar())) return;
  try {
    const doc = await pedir<Documento>("GET", rotaDe(caminho));
    if (este !== pedidoDeAbrir) return;
    // O que foi digitado enquanto o outro abria também precisa ir para o disco.
    if (!descartar && !(await salvar())) return;
    if (este === pedidoDeAbrir) mostrar(doc);
  } catch (e) {
    avisar(mensagem(e));
  }
}

function mostrar(doc: Documento) {
  clearTimeout(espera);
  const editor = editorMarkdown({
    texto: doc.texto,
    rotulo: doc.caminho,
    modo,
    aoMudar: mudou,
    aoSalvar: () => void salvar(),
    aoTrocarModo: (novo) => (modo = novo),
  });
  aberto = { caminho: doc.caminho, versao: doc.versao, salvo: editor.texto(), editor, emConflito: false };
  document.title = `${doc.caminho} · md-utils`;
  el("nome").textContent = doc.caminho;
  el("modos").replaceChildren(editor.alternador);
  el("documento").replaceChildren(editor.corpo);
  history.replaceState(null, "", `#${encodeURIComponent(doc.caminho)}`);
  avisar("");
  situacao("");
  listar();
}

// --- Lista ---------------------------------------------------------------------

function listar() {
  const procura = el<HTMLInputElement>("filtro").value.trim().toLowerCase();
  const achados = documentos.filter((c) => c.toLowerCase().includes(procura));
  el("lista").replaceChildren(
    ...achados.map((caminho) => {
      const corte = caminho.lastIndexOf("/");
      const pasta = corte < 0 ? null : h("small", null, caminho.slice(0, corte));
      const atual = caminho === aberto?.caminho ? "true" : null;
      return h("button", { type: "button", "aria-current": atual, onclick: () => void abrir(caminho) }, caminho.slice(corte + 1), pasta);
    }),
  );
  if (!achados.length)
    el("lista").append(h("p", { class: "vazio" }, procura ? "Nenhum com esse nome." : "Nenhum .md nesta pasta. Crie o primeiro aqui embaixo."));
}

async function criar(e: SubmitEvent) {
  e.preventDefault();
  const formulario = e.target as HTMLFormElement;
  const nome = (new FormData(formulario).get("caminho") as string).trim();
  const caminho = /\.(md|markdown)$/i.test(nome) ? nome : `${nome}.md`;
  if (!(await salvar())) return;
  try {
    const doc = await pedir<Documento>("POST", "/api/documento", { caminho, texto: "" });
    formulario.reset();
    pedidoDeAbrir++;
    await carregarLista();
    mostrar(doc);
  } catch (erro) {
    avisar(mensagem(erro));
  }
}

async function carregarLista() {
  const dados = await pedir<{ pasta: string; documentos: string[] }>("GET", "/api/documentos");
  documentos = dados.documentos;
  el("pasta").textContent = dados.pasta || "md-utils";
  listar();
}

// --- Início --------------------------------------------------------------------

el("filtro").addEventListener("input", listar);
el("novo").addEventListener("submit", (e) => void criar(e as SubmitEvent));
addEventListener("beforeunload", (e) => {
  if (aberto && aberto.editor.texto() !== aberto.salvo) e.preventDefault();
});

try {
  await carregarLista();
  const pedido = decodeURIComponent(location.hash.slice(1));
  const primeiro = documentos.find((c) => c === pedido) ?? documentos.find((c) => /^readme\.md$/i.test(c)) ?? documentos[0];
  if (primeiro) await abrir(primeiro);
} catch (e) {
  avisar(mensagem(e));
}
