/**
 * A página do comando `md-utils`: escolhe um documento, edita e salva sozinha.
 * Os arquivos ficam com o backend em Rust (backend/src/servidor.rs).
 */
import { h } from "../dom.js";
import { editorMarkdown } from "../editor.js";
class ErroDaApi extends Error {
    codigo;
    constructor(codigo, mensagem) {
        super(mensagem);
        this.codigo = codigo;
    }
}
async function pedir(metodo, rota, corpo) {
    let resposta;
    try {
        resposta = await fetch(rota, { method: metodo, body: corpo === undefined ? null : JSON.stringify(corpo) });
    }
    catch {
        throw new ErroDaApi(0, "O md-utils não responde. Ele ainda está aberto no terminal?");
    }
    const dados = await resposta.json();
    if (!resposta.ok)
        throw new ErroDaApi(resposta.status, dados.erro);
    return dados;
}
const el = (id) => document.getElementById(id);
const situacao = (texto) => (el("situacao").textContent = texto);
const mensagem = (e) => (e instanceof Error ? e.message : String(e));
let documentos = [];
let aberto = null;
let modo = "visual";
let espera = 0;
function avisar(texto, ...botoes) {
    el("aviso").hidden = !texto;
    el("aviso").replaceChildren(h("span", null, texto), ...botoes.map(([rotulo, onclick]) => h("button", { type: "button", onclick }, rotulo)));
}
// --- Salvar --------------------------------------------------------------------
/** Um salvamento por vez: o seguinte precisa da versão que o anterior devolve. */
let fila = Promise.resolve(true);
/** Salva o que falta. `false` se não deu (o aviso já está na tela). */
function salvar() {
    clearTimeout(espera);
    return (fila = fila.then(salvarAgora));
}
async function salvarAgora() {
    const doc = aberto;
    if (!doc)
        return true;
    const texto = doc.editor.texto();
    if (texto === doc.salvo) {
        if (el("situacao").textContent === "editando…")
            situacao("salvo"); // desfez o que tinha mudado
        return true;
    }
    if (doc.emConflito)
        return false;
    situacao("salvando…");
    try {
        const { versao } = await pedir("PUT", "/api/documento", { caminho: doc.caminho, texto, versao: doc.versao });
        doc.versao = versao;
        doc.salvo = texto;
        avisar("");
        situacao(doc.editor.texto() === texto ? "salvo" : "editando…");
        return true;
    }
    catch (e) {
        situacao("não salvo");
        if (e instanceof ErroDaApi && e.codigo === 409) {
            doc.emConflito = true;
            avisar("Este arquivo mudou no disco enquanto você editava.", ["Ficar com o meu texto", () => void ficarComOMeu(doc)], ["Abrir o do disco", () => void abrir(doc.caminho, true)]);
        }
        else if (e instanceof ErroDaApi && e.codigo === 404) {
            avisar("Este arquivo foi apagado ou mudou de nome.", ["Criar de novo", () => void criarDeNovo(doc)], ["Descartar", () => void recomecar()]);
        }
        else
            avisar(`Não consegui salvar. ${mensagem(e)}`, ["Tentar de novo", () => void salvar()]);
        return false;
    }
}
async function criarDeNovo(doc) {
    try {
        const criado = await pedir("POST", "/api/documento", { caminho: doc.caminho, texto: doc.editor.texto() });
        doc.versao = criado.versao;
        doc.salvo = criado.texto;
        avisar("");
        situacao("salvo");
        await salvar();
    }
    catch (e) {
        avisar(mensagem(e), ["Tentar de novo", () => void criarDeNovo(doc)]);
    }
}
/** Fecha o documento sem salvar e volta à lista. */
async function recomecar() {
    aberto = null;
    document.title = "md-utils";
    for (const id of ["nome", "modos", "documento"])
        el(id).replaceChildren();
    situacao("");
    avisar("");
    await carregarLista().catch((e) => avisar(mensagem(e)));
}
async function ficarComOMeu(doc) {
    try {
        // Pega a versão de agora: se mudar mais uma vez no meio, o aviso volta.
        doc.versao = (await pedir("GET", rotaDe(doc.caminho))).versao;
        doc.emConflito = false;
        await salvar();
    }
    catch (e) {
        avisar(`Não consegui salvar. ${mensagem(e)}`, ["Tentar de novo", () => void ficarComOMeu(doc)]);
    }
}
const mudou = () => {
    if (aberto?.emConflito)
        return;
    situacao("editando…");
    clearTimeout(espera);
    espera = window.setTimeout(() => void salvar(), 700);
};
// --- Abrir ---------------------------------------------------------------------
const rotaDe = (caminho) => `/api/documento?caminho=${encodeURIComponent(caminho)}`;
/** Conta os pedidos de abrir: se a pessoa clicou em outro no meio, vale o último. */
let pedidoDeAbrir = 0;
async function abrir(caminho, descartar = false) {
    const este = ++pedidoDeAbrir;
    if (!descartar && !(await salvar()))
        return;
    try {
        const doc = await pedir("GET", rotaDe(caminho));
        if (este !== pedidoDeAbrir)
            return;
        // O que foi digitado enquanto o outro abria também precisa ir para o disco.
        if (!descartar && !(await salvar()))
            return;
        if (este === pedidoDeAbrir)
            mostrar(doc);
    }
    catch (e) {
        avisar(mensagem(e));
    }
}
function mostrar(doc) {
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
    const procura = el("filtro").value.trim().toLowerCase();
    const achados = documentos.filter((c) => c.toLowerCase().includes(procura));
    el("lista").replaceChildren(...achados.map((caminho) => {
        const corte = caminho.lastIndexOf("/");
        const pasta = corte < 0 ? null : h("small", null, caminho.slice(0, corte));
        const atual = caminho === aberto?.caminho ? "true" : null;
        return h("button", { type: "button", "aria-current": atual, onclick: () => void abrir(caminho) }, caminho.slice(corte + 1), pasta);
    }));
    if (!achados.length)
        el("lista").append(h("p", { class: "vazio" }, procura ? "Nenhum com esse nome." : "Nenhum .md nesta pasta. Crie o primeiro aqui embaixo."));
}
async function criar(e) {
    e.preventDefault();
    const formulario = e.target;
    const nome = new FormData(formulario).get("caminho").trim();
    const caminho = /\.(md|markdown)$/i.test(nome) ? nome : `${nome}.md`;
    if (!(await salvar()))
        return;
    try {
        const doc = await pedir("POST", "/api/documento", { caminho, texto: "" });
        formulario.reset();
        pedidoDeAbrir++;
        await carregarLista();
        mostrar(doc);
    }
    catch (erro) {
        avisar(mensagem(erro));
    }
}
async function carregarLista() {
    const dados = await pedir("GET", "/api/documentos");
    documentos = dados.documentos;
    el("pasta").textContent = dados.pasta || "md-utils";
    listar();
}
// --- Início --------------------------------------------------------------------
el("filtro").addEventListener("input", listar);
el("novo").addEventListener("submit", (e) => void criar(e));
addEventListener("beforeunload", (e) => {
    if (aberto && aberto.editor.texto() !== aberto.salvo)
        e.preventDefault();
});
try {
    await carregarLista();
    const pedido = decodeURIComponent(location.hash.slice(1));
    const primeiro = documentos.find((c) => c === pedido) ?? documentos.find((c) => /^readme\.md$/i.test(c)) ?? documentos[0];
    if (primeiro)
        await abrir(primeiro);
}
catch (e) {
    avisar(mensagem(e));
}
