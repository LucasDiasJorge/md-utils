/**
 * O caminho de volta: do documento formatado (editado na tela) para o Markdown.
 *
 * A regra de ouro: **o que você não tocou não muda no arquivo**. Cada bloco,
 * item de lista e linha de tabela lembra o trecho exato de onde veio
 * (`Origem.fonte`) e o Markdown que ele geraria sem nenhuma edição
 * (`Origem.marca`). Na hora de escrever, se o que se gera agora é igual à marca,
 * vai o trecho original; só o que mudou é escrito de novo. Assim, corrigir uma
 * palavra não reformata o resto do arquivo (nem apaga os comentários dele).
 */
import { h } from "./dom.js";
import { celulas, lerParaEditar } from "./markdown.js";
const origens = new WeakMap();
/** Por documento: o fim do arquivo, a ordem do último bloco e se usa CRLF. */
const documentos = new WeakMap();
/** O caractere invisível que o editor usa para o cursor sair de um `código`. */
export const INVISIVEL = "\u200B";
/** Põe o Markdown, formatado e editável, dentro de `raiz`. */
export function carregarMarkdown(raiz, md) {
    const { blocos, leitura } = lerParaEditar(md);
    raiz.replaceChildren(...blocos);
    documentos.set(raiz, { cauda: leitura.cauda, ultimo: blocos.length - 1, crlf: md.includes("\r\n") });
    // Os de dentro vêm antes dos de fora na lista: a marca de fora já usa as de dentro.
    for (const { el, ...trecho } of leitura.trechos)
        origens.set(el, { ...trecho, marca: gerar(el) });
}
/** Blocos novos (sem origem no arquivo), para colar dentro de um documento. */
export function blocosDe(md) {
    return lerParaEditar(md).blocos;
}
/** O Markdown do documento, como deve ir para o arquivo. */
export function escreverMarkdown(raiz) {
    const doc = documentos.get(raiz) ?? { cauda: "\n", ultimo: -1, crlf: false };
    const { texto, ultimo } = escreverBlocos(raiz);
    const ordem = ultimo ? origens.get(ultimo)?.ordem : undefined;
    const cauda = ultimo ? (ordem === doc.ultimo ? doc.cauda : "\n") : doc.ultimo < 0 ? doc.cauda : "";
    const md = texto + cauda;
    return doc.crlf ? md.replace(/\n/g, "\r\n") : md;
}
/** Copia os filhos de `de` com as origens deles (o desfazer guarda e devolve cópias). */
export function copiarFilhos(de) {
    const copia = document.createDocumentFragment();
    for (const filho of de.childNodes)
        copia.append(filho.cloneNode(true));
    const novos = copia.querySelectorAll("*");
    de.querySelectorAll("*").forEach((el, i) => {
        const origem = origens.get(el);
        if (origem)
            origens.set(novos[i], origem);
    });
    return copia;
}
/** O Markdown de um pedaço selecionado (para copiar). */
export function escreverTrecho(pedaco) {
    const caixa = h("div");
    // Itens soltos (a seleção começou no meio da lista) voltam para uma lista.
    for (const no of [...pedaco.childNodes]) {
        if (no.nodeName === "LI") {
            if (caixa.lastElementChild?.nodeName !== "UL")
                caixa.append(h("ul"));
            caixa.lastElementChild.append(no);
        }
        else
            caixa.append(no);
    }
    return escreverBlocos(caixa).texto;
}
// ---------------------------------------------------------------------------
// Blocos
// ---------------------------------------------------------------------------
const BLOCOS = new Set(["P", "H1", "H2", "H3", "H4", "H5", "H6", "UL", "OL", "PRE", "BLOCKQUOTE", "HR", "DIV", "TABLE"]);
export function ehBloco(no) {
    return BLOCOS.has(no.nodeName);
}
function escreverBlocos(pai) {
    let texto = "";
    let ultimo = null;
    let soltos = [];
    const juntar = (el, md) => {
        const origem = origens.get(el);
        if (!ultimo)
            texto += origem?.ordem === 0 ? origem.espaco : "";
        else if (origem && origens.get(ultimo)?.ordem === origem.ordem - 1)
            texto += origem.espaco;
        else
            texto += separador(ultimo, el);
        texto += md;
        ultimo = el;
    };
    const fecharSoltos = () => {
        const md = textoDeBloco(soltos);
        if (md)
            juntar(h("p"), md);
        soltos = [];
    };
    for (const no of pai.childNodes) {
        if (!ehBloco(no)) {
            soltos.push(no);
            continue;
        }
        fecharSoltos();
        const md = escreverBloco(no);
        if (md)
            juntar(no, md);
    }
    fecharSoltos();
    return { texto, ultimo };
}
/** Entre dois blocos que não eram vizinhos no arquivo. */
function separador(antes, depois) {
    const titulo = (el) => /^H\d$/.test(el.nodeName);
    return (titulo(antes) || antes.classList.contains("mdu-dica")) && !titulo(depois) ? "\n" : "\n\n";
}
/** O trecho original, se nada mudou; senão, o Markdown gerado. */
function escreverBloco(el) {
    const md = gerar(el);
    const origem = origens.get(el);
    return origem && origem.marca === md ? origem.fonte : md;
}
function gerar(el) {
    if (el.classList.contains("mdu-dica"))
        return el.dataset.md ?? "";
    switch (el.nodeName) {
        case "UL":
        case "OL":
            return gerarLista(el);
        case "LI":
            return gerarItem(el, "1");
        case "TR":
            return gerarLinha(el);
        case "PRE":
            return gerarCodigo(el);
        case "HR":
            return "---";
        case "BLOCKQUOTE":
            return escreverBlocos(el)
                .texto.split("\n")
                .map((l) => (l ? `> ${l}` : ">"))
                .join("\n")
                .replace(/^>$/, "");
        case "TABLE":
            return gerarTabela(el);
        case "DIV": {
            const tabela = el.querySelector("table");
            return tabela ? gerarTabela(tabela) : escreverBlocos(el).texto;
        }
        case "P":
            return textoDeBloco([...el.childNodes]);
        default: {
            const nivel = Number(el.dataset.nivel ?? el.nodeName[1]);
            const texto = paragrafo([...el.childNodes]).replace(/\s*\n\s*/g, " ");
            return texto ? `${"#".repeat(nivel)} ${texto}` : "";
        }
    }
}
/** O texto de um parágrafo ou item. Uma linha com ``` solto abriria um código que engole o resto: vai com "\\". */
function textoDeBloco(nos) {
    return paragrafo(nos).replace(/^(?=```)/gm, "\\");
}
function paragrafo(nos) {
    return escreverInline(nos)
        .split("\n")
        .map((l) => l.trim())
        .filter((l) => l !== "") // uma linha vazia no meio viraria outro parágrafo
        .join("\n");
}
function gerarLista(lista) {
    const numerada = lista.nodeName === "OL";
    let numero = Number(lista.getAttribute("start") ?? 1);
    const linhas = [];
    for (const item of lista.children) {
        if (item.nodeName !== "LI") {
            // Uma lista solta dentro da lista (o navegador às vezes faz isso): é do item anterior.
            const md = ehBloco(item) ? escreverBloco(item) : "";
            if (md)
                linhas.push(recuar(md, "  "));
            continue;
        }
        const li = item;
        const origem = origens.get(li);
        const igual = origem !== undefined && origem.marca === gerarItem(li, "1");
        let md = igual ? origem.fonte : gerarItem(li, String(numero));
        if (!md)
            continue; // item ainda vazio: não vai para o arquivo
        if (numerada && igual)
            md = md.replace(/^(\s*)\d+/, `$1${numero}`);
        linhas.push(md);
        numero++;
    }
    return linhas.join("\n");
}
/** Os nós de texto do item (o que vem antes de uma lista de dentro). */
export function parteInline(el) {
    const nos = [...el.childNodes];
    const corte = nos.findIndex(ehBloco);
    return corte < 0 ? nos : nos.slice(0, corte);
}
function gerarItem(li, numero) {
    const estilo = li.dataset.marcador;
    const numerada = li.parentElement?.nodeName === "OL";
    const marcador = numerada ? `${numero}${estilo === ")" ? ")" : "."}` : estilo === "*" || estilo === "+" ? estilo : "-";
    const nos = parteInline(li);
    const conteudo = textoDeBloco(nos);
    const dentro = [...li.childNodes].slice(nos.length).filter(ehBloco).map(escreverBloco).filter(Boolean);
    if (!conteudo && !dentro.length)
        return "";
    const caixa = li.classList.contains("mdu-tarefa") ? (li.classList.contains("mdu-feita") ? "[x] " : "[ ] ") : "";
    const recuo = " ".repeat(marcador.length + 1);
    const partes = [`${marcador} ${caixa}${conteudo.replace(/\n/g, `\n${recuo}`)}`];
    for (const md of dentro)
        partes.push(recuar(md, recuo));
    return partes.join("\n");
}
function recuar(md, recuo) {
    return md
        .split("\n")
        .map((l) => (l ? recuo + l : l))
        .join("\n");
}
function gerarCodigo(pre) {
    const codigo = textoPuro(pre).replace(/\n$/, "");
    if (!codigo.trim())
        return "";
    // A cerca precisa ser maior do que qualquer ``` que esteja no código.
    const maior = Math.max(2, ...[...codigo.matchAll(/^\s*(`{3,})/gm)].map((m) => m[1].length));
    const cerca = "`".repeat(maior + 1);
    return `${cerca}${pre.dataset.lingua ?? ""}\n${codigo}\n${cerca}`;
}
/** O texto como está, com cada `<br>` virando quebra. */
export function textoPuro(no) {
    if (no.nodeName === "BR")
        return "\n";
    if (no.nodeType === Node.TEXT_NODE)
        return limpar(no.nodeValue ?? "");
    return [...no.childNodes].map(textoPuro).join("");
}
function gerarTabela(tabela) {
    const linhas = [...tabela.rows];
    if (!linhas.length || !textoPuro(tabela).trim())
        return "";
    const colunas = linhas[0].cells.length;
    const antigo = tabela.dataset.separador ?? "";
    const separador = antigo && celulas(antigo).length === colunas ? antigo : `|${"---|".repeat(colunas)}`;
    const [cabecalho, ...corpo] = linhas.map((tr) => {
        const md = gerarLinha(tr);
        const origem = origens.get(tr);
        return origem && origem.marca === md ? origem.fonte : md;
    });
    return [cabecalho, separador, ...corpo].join("\n");
}
function gerarLinha(tr) {
    const partes = [...tr.cells].map((c) => paragrafo([...c.childNodes])
        .replace(/\n/g, " ")
        .replace(/\|/g, "\\|"));
    return `| ${partes.join(" | ")} |`;
}
// ---------------------------------------------------------------------------
// Dentro da linha
// ---------------------------------------------------------------------------
function limpar(texto) {
    return texto.replaceAll(INVISIVEL, "").replace(/\u00A0/g, " ");
}
function escreverInline(nos, dentroDe = "") {
    return nos.map((no) => escreverNo(no, dentroDe)).join("");
}
function escreverNo(no, dentroDe) {
    if (no.nodeType === Node.TEXT_NODE)
        return limpar(no.nodeValue ?? "");
    if (!(no instanceof HTMLElement))
        return "";
    if (no.nodeName === "BR")
        return "\n";
    if (no.classList.contains("mdu-dica"))
        return no.dataset.md ?? "";
    const filhos = (dentro) => escreverInline([...no.childNodes], dentro);
    switch (no.nodeName) {
        case "CODE": {
            const codigo = limpar(no.textContent ?? "");
            return codigo.trim() ? `\`${codigo}\`` : codigo;
        }
        case "STRONG":
        case "B":
            return dentroDe.includes("negrito") ? filhos(dentroDe) : cercar("**", filhos(`${dentroDe} negrito`));
        case "EM":
        case "I": {
            if (dentroDe.includes("italico"))
                return filhos(dentroDe);
            const texto = filhos(`${dentroDe} italico`);
            // Junto de negrito, o "_" evita asteriscos seguidos ("***"), que confundem a leitura.
            return cercar(no.dataset.m ?? (dentroDe.includes("negrito") || texto.includes("*") ? "_" : "*"), texto);
        }
        case "DIV":
        case "P":
            return `\n${filhos(dentroDe)}`;
        default: {
            const texto = filhos(dentroDe);
            return no.classList.contains("mdu-link") && texto.trim() ? `[${texto}](${no.title})` : texto;
        }
    }
}
/** Põe a marca em volta do texto, linha por linha e sem abraçar os espaços das pontas. */
function cercar(marca, texto) {
    return texto
        .split("\n")
        .map((linha) => linha.replace(/^(\s*)(\S(?:.*\S)?)(\s*)$/, (_, antes, meio, depois) => antes + marca + meio + marca + depois))
        .join("\n");
}
