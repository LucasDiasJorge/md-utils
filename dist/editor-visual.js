/**
 * O editor visual de Markdown: você escreve direto no documento formatado, sem
 * ver a sintaxe.
 *
 * Como funciona:
 * - o texto vira elementos (markdown.ts) dentro de uma área `contenteditable`;
 * - o navegador cuida do cursor e da digitação; Enter, Backspace no começo da
 *   linha, colar e os botões são tratados aqui, para o resultado ser sempre um
 *   documento que sabemos escrever de volta;
 * - a cada mudança, o documento vira Markdown de novo (markdown-escrever.ts), e o
 *   que você não tocou sai idêntico ao arquivo.
 *
 * Quem gosta de digitar Markdown também pode: "- ", "## ", "[ ] ", `código` e
 * **negrito** são reconhecidos enquanto você escreve.
 *
 * O desfazer é próprio (cópias do documento), porque o do navegador se perde
 * quando o código mexe nos elementos.
 */
import { h, trocar } from "./dom.js";
import { tradutor } from "./textos.js";
import { inline } from "./markdown.js";
import { blocosDe, carregarMarkdown, copiarFilhos, ehBloco, escreverMarkdown, escreverTrecho, INVISIVEL, parteInline, textoPuro, } from "./markdown-escrever.js";
const LINHAS = "p,h1,h2,h3,h4,h5,h6,li,pre,td,th";
const MAXIMO_DESFAZER = 200;
export function editorVisual(opcoes = {}) {
    const t = tradutor(opcoes);
    const numerados = (opcoes.atalhos ?? []).filter((a) => a.prefixo);
    const raiz = h("div", {
        class: "mdu-markdown mdu-documento",
        contenteditable: "true",
        role: "textbox",
        "aria-multiline": "true",
        "aria-label": opcoes.rotulo ?? t("Documento"),
        spellcheck: "false",
    });
    let ultimoTexto = "";
    /** Mudanças feitas por comandos daqui: o evento `input` delas é ignorado. */
    let interno = false;
    // --- Cursor e seleção --------------------------------------------------------
    const intervalo = () => {
        const s = getSelection();
        if (!s?.rangeCount)
            return null;
        const r = s.getRangeAt(0);
        return raiz.contains(r.startContainer) && raiz.contains(r.endContainer) ? r : null;
    };
    /** A última seleção dentro do documento (clicar num botão pode tirar o foco). */
    let guardado = null;
    const porCursor = (no, posicao) => {
        raiz.focus({ preventScroll: true });
        getSelection()?.collapse(no, posicao);
    };
    const cursorNoInicio = (el) => {
        const texto = document.createTreeWalker(el, NodeFilter.SHOW_TEXT).nextNode();
        if (texto)
            porCursor(texto, 0);
        else
            porCursor(el, 0);
    };
    const cursorNoFim = (el) => {
        const nos = parteInline(el);
        const ultimo = nos[nos.length - 1];
        if (!ultimo)
            porCursor(el, 0);
        else if (ultimo.nodeType === Node.TEXT_NODE)
            porCursor(ultimo, ultimo.nodeValue.length);
        else
            porCursor(el, nos.length - (ultimo.nodeName === "BR" ? 1 : 0));
    };
    const linhaDe = (no) => {
        const el = no instanceof HTMLElement ? no : (no?.parentElement ?? null);
        const linha = el?.closest(LINHAS) ?? null;
        return linha && linha !== raiz && raiz.contains(linha) ? linha : null;
    };
    const linhaAtual = () => linhaDe(intervalo()?.startContainer);
    const noInicio = (linha) => {
        const r = intervalo();
        if (!r?.collapsed)
            return false;
        const antes = document.createRange();
        antes.selectNodeContents(linha);
        antes.setEnd(r.startContainer, r.startOffset);
        return textoPuro(antes.cloneContents()) === "";
    };
    const noFim = (linha) => {
        const r = intervalo();
        if (!r?.collapsed)
            return false;
        const depois = document.createRange();
        depois.selectNodeContents(linha);
        depois.setStart(r.startContainer, r.startOffset);
        const corte = [...linha.childNodes].find(ehBloco);
        if (corte && depois.comparePoint(linha, [...linha.childNodes].indexOf(corte)) >= 0)
            depois.setEndBefore(corte);
        return textoPuro(depois.cloneContents()).trim() === "";
    };
    /** Faz uma mudança na estrutura e devolve o cursor ao mesmo texto (ou ao fim de `fn()`). */
    const mantendoCursor = (fn) => {
        const r = intervalo();
        const antes = r && { a: r.startContainer, ai: r.startOffset, b: r.endContainer, bi: r.endOffset };
        const destino = fn();
        if (antes && antes.a.nodeType === Node.TEXT_NODE && antes.b.nodeType === Node.TEXT_NODE && raiz.contains(antes.a) && raiz.contains(antes.b)) {
            raiz.focus({ preventScroll: true });
            getSelection()?.setBaseAndExtent(antes.a, antes.ai, antes.b, antes.bi);
        }
        else if (destino)
            cursorNoFim(destino);
    };
    // --- Peças do documento --------------------------------------------------------
    const textoDaLinha = (linha) => parteInline(linha).map(textoPuro).join("");
    const vazia = (linha) => textoDaLinha(linha).trim() === "" && !parteInline(linha).some((n) => n instanceof HTMLElement && n.classList.contains("mdu-dica"));
    const ehLista = (el) => el?.nodeName === "UL" || el?.nodeName === "OL";
    const ehDica = (el) => !!el?.classList.contains("mdu-dica");
    /** O bloco direto do documento que contém o elemento. */
    const blocoDe = (el) => {
        let b = el;
        while (b.parentElement && b.parentElement !== raiz)
            b = b.parentElement;
        return b;
    };
    /** Tira restos vazios (<strong></strong>) e garante um <br> na linha vazia (sem ele, não há onde pôr o cursor). */
    const arrumarLinha = (linha) => {
        linha.querySelectorAll("strong,b,em,i,code,span").forEach((el) => {
            if (!el.textContent && !el.querySelector("br") && el.closest(LINHAS) === linha)
                el.remove();
        });
        if (linha.nodeName !== "PRE" && textoDaLinha(linha) === "")
            linha.prepend(h("br"));
    };
    const novaLinha = (tag, props = null) => h(tag, props, h("br"));
    const trocarTag = (el, tag) => {
        if (el.nodeName === tag.toUpperCase())
            return el;
        const novo = h(tag);
        novo.append(...el.childNodes);
        el.replaceWith(novo);
        return novo;
    };
    /** Leva um item para fora da lista, como parágrafo (a lista se divide em duas, se preciso). */
    const itemParaParagrafo = (li) => {
        while (li.parentElement?.closest("li"))
            diminuirRecuo(li);
        const lista = li.parentElement;
        const p = h("p");
        const texto = parteInline(li);
        const dentro = [...li.childNodes].slice(texto.length);
        p.append(...texto);
        const depois = [];
        while (li.nextSibling) {
            depois.push(li.nextSibling);
            li.nextSibling.remove();
        }
        lista.after(p, ...dentro);
        if (depois.length) {
            const resto = h(lista.nodeName === "OL" ? "ol" : "ul");
            resto.append(...depois);
            (dentro[dentro.length - 1] ?? p).after(resto);
        }
        li.remove();
        if (!lista.children.length)
            lista.remove();
        arrumarLinha(p);
        return p;
    };
    const aumentarRecuo = (li) => {
        const anterior = li.previousElementSibling;
        if (anterior?.nodeName !== "LI")
            return false;
        let lista = anterior.lastElementChild;
        if (!lista || !ehLista(lista)) {
            lista = h(li.parentElement.nodeName === "OL" ? "ol" : "ul");
            anterior.append(lista);
        }
        lista.append(li);
        return true;
    };
    const diminuirRecuo = (li) => {
        const lista = li.parentElement;
        const pai = lista.parentElement?.closest("li");
        if (!pai)
            return false;
        // Os irmãos de baixo passam a ser filhos dele: a ordem na tela não muda.
        const irmaos = [];
        while (li.nextElementSibling) {
            irmaos.push(li.nextElementSibling);
            li.nextElementSibling.remove();
        }
        if (irmaos.length) {
            const dentro = ehLista(li.lastElementChild) ? li.lastElementChild : li.appendChild(h(lista.nodeName === "OL" ? "ol" : "ul"));
            dentro.append(...irmaos);
        }
        pai.after(li);
        if (!lista.children.length)
            lista.remove();
        return true;
    };
    /** O número que o texto traz depois do prefixo ("CA-07: …" → "07"), ou `null`. */
    const numeroDe = (texto, prefixo) => texto.toLowerCase().startsWith(prefixo.toLowerCase()) ? (/^\d+/.exec(texto.slice(prefixo.length))?.[0] ?? null) : null;
    /** O atalho que numera este item, se for um deles. */
    const numeradoPor = (texto) => numerados.find((a) => numeroDe(texto.trim(), a.prefixo) !== null);
    /** O item tem só o número, sem nada escrito? */
    const soNumero = (texto) => {
        const a = numeradoPor(texto);
        return !!a && /^\s*:?$/.test(texto.trim().slice(a.prefixo.length + numeroDe(texto.trim(), a.prefixo).length));
    };
    const proximoNumero = (prefixo) => {
        const numeros = [...raiz.querySelectorAll("li")].map((li) => Number(numeroDe(li.textContent?.trim() ?? "", prefixo) ?? 0));
        return `${prefixo}${String(Math.max(0, ...numeros) + 1).padStart(2, "0")}: `;
    };
    /**
     * Todo documento precisa de lugares para clicar e escrever: um parágrafo vazio
     * nas seções sem conteúdo e no fim. Vazio não vai para o arquivo.
     */
    const garantirLugares = () => {
        for (const no of [...raiz.childNodes]) {
            // Texto solto ou <div> do navegador vira parágrafo.
            if (!ehBloco(no)) {
                const anterior = no.previousSibling;
                if (no.nodeType === Node.TEXT_NODE && !no.nodeValue?.trim())
                    no.remove();
                else if (anterior?.nodeName === "P" && anterior.dataset.solto)
                    mantendoCursor(() => (anterior.appendChild(no), null));
                else
                    mantendoCursor(() => {
                        const p = h("p", { "data-solto": "1" });
                        no.replaceWith(p);
                        p.append(no);
                        return p;
                    });
            }
            else if (no.nodeName === "DIV" && !no.className)
                mantendoCursor(() => trocarTag(no, "p"));
        }
        raiz.querySelectorAll("[data-solto]").forEach((p) => delete p.dataset.solto);
        for (const titulo of raiz.querySelectorAll(":scope > h2")) {
            let ultimo = titulo;
            while (ehDica(ultimo.nextElementSibling))
                ultimo = ultimo.nextElementSibling;
            const proximo = ultimo.nextElementSibling;
            if (!proximo || /^H[12]$/.test(proximo.nodeName))
                ultimo.after(novaLinha("p"));
        }
        if (raiz.lastElementChild?.nodeName !== "P")
            raiz.append(novaLinha("p"));
    };
    /** Os textos de ajuda em cinza ("Escreva aqui…") nas linhas vazias. São só CSS: não entram no texto. */
    const atualizarFantasmas = () => {
        for (const el of raiz.querySelectorAll("p,li")) {
            let ajuda = "";
            if (el.nodeName === "LI") {
                if (vazia(el))
                    ajuda = t("Escreva o item…");
                else if (soNumero(textoDaLinha(el)))
                    ajuda = numeradoPor(textoDaLinha(el))?.ajuda ?? t("Escreva o item…");
            }
            else if (el.parentElement === raiz &&
                vazia(el) &&
                (el === raiz.firstElementChild || ehDica(el.previousElementSibling) || el.previousElementSibling?.nodeName === "H2")) {
                ajuda = t("Escreva aqui…");
            }
            if ((el.dataset.ajuda ?? "") === ajuda)
                continue;
            if (ajuda)
                el.dataset.ajuda = ajuda;
            else
                delete el.dataset.ajuda;
        }
    };
    // --- Desfazer ------------------------------------------------------------------
    let passos = [];
    let passo = -1;
    let ultimaMudanca = { tipo: "outra", quando: 0, linha: null };
    const lerCursor = () => {
        const r = intervalo();
        if (!r)
            return null;
        const caminho = [];
        for (let no = r.startContainer; no !== raiz; no = no.parentNode)
            caminho.unshift([...no.parentNode.childNodes].indexOf(no));
        return { caminho, posicao: r.startOffset };
    };
    const guardarPasso = (tipo) => {
        const agora = Date.now();
        const linha = linhaAtual();
        // Digitação seguida na mesma linha é um passo só.
        const junta = tipo !== "outra" && passo > 0 && tipo === ultimaMudanca.tipo && linha === ultimaMudanca.linha && agora - ultimaMudanca.quando < 1000;
        const novo = { copia: copiarFilhos(raiz), cursor: lerCursor() };
        passos.length = passo + 1;
        if (junta)
            passos[passo] = novo;
        else
            passos.push(novo);
        if (passos.length > MAXIMO_DESFAZER)
            passos.shift();
        passo = passos.length - 1;
        ultimaMudanca = { tipo, quando: agora, linha };
    };
    const irParaPasso = (n) => {
        if (n < 0 || n >= passos.length)
            return;
        passo = n;
        raiz.replaceChildren(copiarFilhos(passos[n].copia));
        ultimaMudanca = { tipo: "outra", quando: 0, linha: null };
        const cursor = passos[n].cursor;
        let no = raiz;
        for (const i of cursor?.caminho ?? [])
            no = no?.childNodes[i];
        if (cursor && no)
            porCursor(no, Math.min(cursor.posicao, no.nodeType === Node.TEXT_NODE ? no.nodeValue.length : no.childNodes.length));
        avisarMudanca();
    };
    const avisarMudanca = () => {
        atualizarFantasmas();
        atualizarBarra();
        const agora = escreverMarkdown(raiz);
        if (agora === ultimoTexto)
            return;
        ultimoTexto = agora;
        opcoes.aoMudar?.(agora);
    };
    /** Fecha uma mudança: arruma o documento, guarda o passo do desfazer e avisa. */
    const mudou = (tipo) => {
        garantirLugares();
        guardarPasso(tipo);
        avisarMudanca();
    };
    // --- Comandos ------------------------------------------------------------------
    /** Um comando do navegador (negrito, apagar seleção), sem disparar o nosso `input`. */
    const comandoDoNavegador = (nome, valor) => {
        interno = true;
        document.execCommand("styleWithCSS", false, "false");
        document.execCommand(nome, false, valor);
        interno = false;
        tirarEstilos();
    };
    const apagarSelecao = () => {
        if (intervalo()?.collapsed === false)
            comandoDoNavegador("delete");
    };
    /** O navegador põe `style` nos elementos ao juntar linhas; no Markdown não há estilo. */
    const tirarEstilos = () => raiz.querySelectorAll("[style]").forEach((el) => el.removeAttribute("style"));
    /** Volta o foco e a seleção para o documento antes de um botão agir. */
    const retomar = () => {
        if (!intervalo() && guardado && raiz.contains(guardado.startContainer)) {
            raiz.focus({ preventScroll: true });
            const s = getSelection();
            s?.removeAllRanges();
            s?.addRange(guardado);
        }
        if (!intervalo())
            cursorNoFim(raiz.lastElementChild);
        return linhaAtual() !== null;
    };
    /** Divide a linha no cursor: o que está depois dele vai para `nova`. */
    const dividir = (linha, nova) => {
        const r = document.createRange();
        r.selectNodeContents(linha);
        const s = intervalo();
        r.setStart(s.startContainer, s.startOffset);
        nova.replaceChildren(r.extractContents());
        linha.after(nova);
        arrumarLinha(linha);
        arrumarLinha(nova);
    };
    const inserirTexto = (texto) => {
        const r = intervalo();
        if (!r)
            return;
        r.deleteContents();
        const no = document.createTextNode(texto);
        r.insertNode(no);
        porCursor(no, texto.length);
    };
    /** Enter. */
    const novaLinhaNoCursor = () => {
        apagarSelecao();
        const linha = linhaAtual();
        if (!linha)
            return;
        if (linha.nodeName === "TD" || linha.nodeName === "TH") {
            irParaCelula(linha, "abaixo");
        }
        else if (linha.nodeName === "PRE") {
            const texto = textoPuro(linha);
            if (noFim(linha) && /\n\n\n?$/.test(texto)) {
                // Duas linhas vazias no fim do código: sai do bloco.
                linha.replaceChildren(h("code", null, texto.replace(/\n+$/, "")));
                const p = novaLinha("p");
                linha.after(p);
                cursorNoInicio(p);
            }
            else {
                const fim = noFim(linha) && !texto.endsWith("\n");
                inserirTexto(fim ? "\n\n" : "\n");
                // A última quebra só abre a linha (sem ela, a linha vazia do fim não aparece).
                if (fim)
                    porCursor(getSelection().anchorNode, 1);
            }
        }
        else if (linha.nodeName === "LI") {
            const texto = textoDaLinha(linha);
            if (vazia(linha) || soNumero(texto)) {
                // Enter num item vazio sai da lista (ou sobe um nível).
                const sozinho = linha.parentElement.children.length === 1 && soNumero(texto);
                if (sozinho)
                    return;
                if (diminuirRecuo(linha))
                    cursorNoFim(linha);
                else {
                    const p = itemParaParagrafo(linha);
                    if (!vazia(p))
                        p.replaceChildren(h("br"));
                    cursorNoInicio(p);
                }
            }
            else {
                const prefixo = noFim(linha) ? numeradoPor(texto)?.prefixo : undefined;
                const numero = prefixo ? proximoNumero(prefixo) : "";
                const nova = h("li", { class: linha.classList.contains("mdu-tarefa") ? "mdu-tarefa" : null, "data-marcador": linha.dataset.marcador });
                dividir(linha, nova);
                if (numero) {
                    nova.querySelector("br")?.remove();
                    nova.prepend(numero);
                    porCursor(nova.firstChild, numero.length);
                }
                else
                    cursorNoInicio(nova);
            }
        }
        else {
            const texto = textoDaLinha(linha).trim();
            const citacao = linha.closest("blockquote");
            if (linha.nodeName === "P" && /^(-{3,}|\*{3,}|_{3,})$/.test(texto)) {
                const p = novaLinha("p");
                linha.replaceWith(h("hr"), p);
                cursorNoInicio(p);
            }
            else if (linha.nodeName === "P" && /^```[\w-]*$/.test(texto)) {
                const pre = h("pre", { "data-lingua": texto.slice(3) || null }, h("code", null, "\n"));
                linha.replaceWith(pre);
                porCursor(pre.firstChild.firstChild, 0);
            }
            else if (citacao && vazia(linha)) {
                citacao.after(linha);
                if (!citacao.childNodes.length)
                    citacao.remove();
                cursorNoInicio(linha);
            }
            else {
                const nova = h("p");
                dividir(linha, nova);
                cursorNoInicio(nova);
            }
        }
        mudou("outra");
    };
    /** Backspace no começo da linha. Devolve `true` se já tratou (o navegador não age). */
    const apagarNoInicio = (linha) => {
        switch (linha.nodeName) {
            case "TD":
            case "TH":
                return true;
            case "PRE":
                if (textoPuro(linha).trim())
                    return true;
                break;
            case "LI":
                if (!diminuirRecuo(linha))
                    linha = itemParaParagrafo(linha);
                cursorNoInicio(linha);
                mudou("outra");
                return true;
        }
        if (linha.nodeName === "PRE") {
            const p = novaLinha("p");
            linha.replaceWith(p);
            cursorNoInicio(p);
            mudou("outra");
            return true;
        }
        const citacao = linha.closest("blockquote");
        if (citacao && linha === citacao.firstElementChild) {
            citacao.before(linha);
            if (!citacao.childNodes.length)
                citacao.remove();
            cursorNoInicio(linha);
            mudou("outra");
            return true;
        }
        const anterior = linha.previousElementSibling;
        if (!anterior || ehDica(anterior))
            return true; // a dica do modelo não se apaga sem querer
        if (anterior.nodeName === "HR") {
            anterior.remove();
            mudou("outra");
            return true;
        }
        // Junta com a linha de cima.
        const itens = anterior.querySelectorAll("li");
        const alvo = ehLista(anterior) ? itens[itens.length - 1] : /^(P|H\d)$/.test(anterior.nodeName) ? anterior : null;
        if (!alvo) {
            // Tabela, código ou citação: o cursor entra nela; a linha vazia some.
            const celulasOuLinhas = anterior.matches(LINHAS) ? [anterior] : [...anterior.querySelectorAll(LINHAS)];
            const destino = celulasOuLinhas[celulasOuLinhas.length - 1];
            if (vazia(linha))
                linha.remove();
            if (destino)
                cursorNoFim(destino);
            mudou("outra");
            return true;
        }
        if (vazia(alvo) && alvo.nodeName === "P") {
            alvo.remove();
            cursorNoInicio(linha);
        }
        else {
            if (/^H\d$/.test(linha.nodeName) && !vazia(linha)) {
                // Um título não se cola no texto de cima: primeiro vira texto.
                cursorNoInicio(trocarTag(linha, "p"));
                mudou("outra");
                return true;
            }
            cursorNoFim(alvo);
            const r = intervalo();
            const no = r.startContainer;
            const posicao = r.startOffset;
            if (!vazia(linha)) {
                if (vazia(alvo))
                    alvo.querySelector(":scope > br")?.remove();
                const corte = [...alvo.childNodes].find(ehBloco) ?? null;
                for (const filho of [...linha.childNodes])
                    alvo.insertBefore(filho, corte);
            }
            linha.remove();
            porCursor(no, Math.min(posicao, no.nodeType === Node.TEXT_NODE ? no.nodeValue.length : no.childNodes.length));
        }
        mudou("outra");
        return true;
    };
    /** As linhas que a seleção pega (sem as de tabela). */
    const linhasSelecionadas = () => {
        const r = intervalo();
        if (!r)
            return [];
        const atual = linhaDe(r.startContainer);
        if (r.collapsed)
            return atual ? [atual] : [];
        return [...raiz.querySelectorAll("p,h1,h2,h3,h4,li,pre")].filter((el) => {
            const texto = document.createRange();
            const nos = parteInline(el);
            if (!nos.length)
                return r.intersectsNode(el);
            texto.setStartBefore(nos[0]);
            texto.setEndAfter(nos[nos.length - 1]);
            return r.compareBoundaryPoints(Range.END_TO_START, texto) < 0 && r.compareBoundaryPoints(Range.START_TO_END, texto) > 0;
        });
    };
    const tipoDaLinha = (linha) => {
        if (linha?.nodeName !== "LI")
            return linha?.nodeName.toLowerCase() ?? "";
        return linha.classList.contains("mdu-tarefa") ? "tarefa" : linha.parentElement.nodeName.toLowerCase();
    };
    /** Uma linha qualquer vira parágrafo (item sai da lista, código vira texto). */
    const paraParagrafo = (linha) => {
        if (linha.nodeName === "LI")
            return itemParaParagrafo(linha);
        if (linha.nodeName === "PRE") {
            const partes = textoPuro(linha).replace(/\n$/, "").split("\n");
            const p = h("p", null, partes.flatMap((parte, i) => (i ? [h("br"), parte] : [parte])));
            linha.replaceWith(p);
            arrumarLinha(p);
            return p;
        }
        return trocarTag(linha, "p");
    };
    const transformar = (tipo) => {
        if (!retomar())
            return;
        const linhas = linhasSelecionadas();
        const primeira = linhas[0];
        if (!primeira)
            return;
        // Numa tabela (ou já num código), "Texto" abre um parágrafo logo abaixo.
        if (primeira.matches("td,th") || (primeira.nodeName === "PRE" && tipo === "p")) {
            if (tipo !== "p")
                return;
            const p = novaLinha("p");
            blocoDe(primeira).after(p);
            cursorNoInicio(p);
            mudou("outra");
            return;
        }
        // Clicar de novo no tipo que já está ativo volta para texto.
        const desligar = tipo !== "p" && linhas.every((l) => tipoDaLinha(l) === tipo);
        mantendoCursor(() => {
            let ultima = null;
            if (tipo === "pre" && !desligar) {
                const pre = h("pre", null, h("code", null, linhas.map(textoDaLinha).join("\n") || "\n"));
                const ps = linhas.map(paraParagrafo);
                ps[0].before(pre);
                ps.forEach((p) => p.remove());
                return pre.firstElementChild;
            }
            for (const linha of linhas) {
                if (desligar || tipo === "p")
                    ultima = paraParagrafo(linha);
                else if (tipo === "h2" || tipo === "h3")
                    ultima = trocarTag(paraParagrafo(linha), tipo);
                else
                    ultima = paraItem(linha, tipo);
            }
            return ultima;
        });
        mudou("outra");
    };
    const paraItem = (linha, tipo) => {
        const tag = tipo === "ol" ? "ol" : "ul";
        let li = linha;
        if (linha.nodeName === "LI") {
            if (linha.parentElement.nodeName !== tag.toUpperCase())
                trocarTag(linha.parentElement, tag);
        }
        else {
            const p = paraParagrafo(linha);
            li = h("li");
            li.append(...p.childNodes);
            const anterior = p.previousElementSibling;
            const seguinte = p.nextElementSibling;
            if (anterior?.nodeName === tag.toUpperCase()) {
                anterior.append(li);
                p.remove();
                if (seguinte?.nodeName === tag.toUpperCase()) {
                    anterior.append(...seguinte.childNodes);
                    seguinte.remove();
                }
            }
            else if (seguinte?.nodeName === tag.toUpperCase()) {
                seguinte.prepend(li);
                p.remove();
            }
            else
                p.replaceWith(h(tag, null, li));
        }
        li.classList.toggle("mdu-tarefa", tipo === "tarefa");
        if (tipo !== "tarefa")
            li.classList.remove("mdu-feita");
        if (!li.className)
            li.removeAttribute("class");
        return li;
    };
    const formatar = (comando) => {
        if (!retomar() || linhaAtual()?.matches("pre,h1,h2,h3,h4"))
            return;
        comandoDoNavegador(comando);
        mudou("outra");
    };
    /** Põe ou tira o `código` da seleção. */
    const alternarCodigo = () => {
        if (!retomar())
            return;
        const r = intervalo();
        const linha = linhaAtual();
        if (linha?.nodeName === "PRE")
            return;
        const dentro = (r.commonAncestorContainer instanceof HTMLElement ? r.commonAncestorContainer : r.commonAncestorContainer.parentElement)?.closest("code");
        if (dentro) {
            const nos = [...dentro.childNodes];
            mantendoCursor(() => (dentro.replaceWith(...nos), linha));
        }
        else {
            if (linha !== linhaDe(r.endContainer))
                return; // código em linha não atravessa linhas
            const texto = r.toString().replaceAll(INVISIVEL, "") || t("código");
            const code = h("code", null, texto);
            r.deleteContents();
            r.insertNode(code);
            code.after(INVISIVEL);
            getSelection()?.setBaseAndExtent(code.firstChild, 0, code.firstChild, texto.length);
        }
        mudou("outra");
    };
    // --- Tabelas -------------------------------------------------------------------
    const inserirTabela = () => {
        if (!retomar())
            return;
        const linha = linhaAtual();
        const linhaDeCelulas = (tag) => h("tr", null, h(tag, null, h("br")), h(tag, null, h("br")));
        const tabela = h("div", { class: "mdu-tabela-envoltorio" }, h("table", { class: "mdu-tabela" }, h("thead", null, linhaDeCelulas("th")), h("tbody", null, linhaDeCelulas("td"), linhaDeCelulas("td"))));
        const bloco = blocoDe(linha);
        if (bloco.nodeName === "P" && vazia(bloco))
            bloco.replaceWith(tabela);
        else
            bloco.after(tabela);
        cursorNoInicio(tabela.querySelector("th"));
        mudou("outra");
    };
    const celulaAtual = () => {
        const linha = linhaAtual();
        return linha?.matches("td,th") ? linha : null;
    };
    const novaLinhaDeTabela = (tabela, depoisDe) => {
        const colunas = tabela.rows[0].cells.length;
        const tr = h("tr", null, Array.from({ length: colunas }, () => h("td", null, h("br"))));
        if (depoisDe.parentElement.nodeName === "THEAD")
            (tabela.tBodies[0] ?? tabela.appendChild(h("tbody"))).prepend(tr);
        else
            depoisDe.after(tr);
        return tr;
    };
    const irParaCelula = (celula, para) => {
        const tabela = celula.closest("table");
        const tr = celula.parentElement;
        const todas = [...tabela.querySelectorAll("th,td")];
        let destino;
        if (para === "abaixo")
            destino = (tabela.rows[tr.rowIndex + 1] ?? novaLinhaDeTabela(tabela, tr)).cells[celula.cellIndex];
        else if (para === "proxima")
            destino = todas[todas.indexOf(celula) + 1] ?? novaLinhaDeTabela(tabela, tr).cells[0];
        else
            destino = todas[todas.indexOf(celula) - 1];
        if (destino)
            cursorNoFim(destino);
    };
    const mexerNaTabela = (acao) => {
        if (!retomar())
            return;
        const celula = celulaAtual();
        if (!celula)
            return;
        const tabela = celula.closest("table");
        const tr = celula.parentElement;
        const coluna = celula.cellIndex;
        const colunas = tabela.rows[0].cells.length;
        if (acao === "+linha")
            cursorNoInicio(novaLinhaDeTabela(tabela, tr).cells[coluna] ?? celula);
        else if (acao === "+coluna") {
            for (const l of tabela.rows) {
                while (l.cells.length <= coluna)
                    l.append(h("td", null, h("br")));
                l.cells[coluna].after(h(l.parentElement.nodeName === "THEAD" ? "th" : "td", null, h("br")));
            }
            cursorNoInicio(tr.cells[coluna + 1]);
        }
        else if ((acao === "-linha" && tr.parentElement.nodeName === "THEAD") || (acao === "-coluna" && colunas === 1)) {
            // Sem cabeçalho ou sem colunas não há tabela: some inteira.
            const p = novaLinha("p");
            blocoDe(tabela).replaceWith(p);
            cursorNoInicio(p);
        }
        else if (acao === "-linha") {
            const vizinha = tabela.rows[tr.rowIndex + 1] ?? tabela.rows[tr.rowIndex - 1];
            tr.remove();
            cursorNoFim(vizinha.cells[Math.min(coluna, vizinha.cells.length - 1)]);
        }
        else {
            for (const l of tabela.rows)
                l.cells[coluna]?.remove();
            cursorNoFim(tr.cells[Math.max(0, coluna - 1)] ?? tabela.rows[0].cells[0]);
        }
        mudou("outra");
    };
    // --- Seções --------------------------------------------------------------------
    const semAcento = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase();
    const adicionarNaSecao = (a) => {
        let titulo = [...raiz.querySelectorAll(":scope > h2")].find((el) => semAcento(textoPuro(el)) === semAcento(a.secao));
        if (!titulo) {
            titulo = h("h2", null, a.secao);
            if (vazia(raiz.lastElementChild))
                raiz.lastElementChild.before(titulo);
            else
                raiz.append(titulo);
        }
        let fim = titulo;
        let lista = null;
        for (let el = titulo.nextElementSibling; el && !/^H[12]$/.test(el.nodeName); el = el.nextElementSibling) {
            if (el.nodeName === "UL")
                lista = el;
            if (el.nodeName !== "P" || !vazia(el))
                fim = el;
        }
        // Já há um item esperando texto? O cursor vai para ele, em vez de criar outro.
        const ultimo = lista?.lastElementChild;
        let li = ultimo && (vazia(ultimo) || (a.prefixo && soNumero(textoDaLinha(ultimo)))) ? ultimo : null;
        if (!li) {
            li = novaLinha("li");
            if (lista)
                lista.append(li);
            else {
                const vazio = fim.nextElementSibling;
                fim.after(h("ul", null, li));
                if (vazio?.nodeName === "P" && vazia(vazio) && vazio !== raiz.lastElementChild)
                    vazio.remove();
            }
        }
        if (a.tarefa)
            li.classList.add("mdu-tarefa");
        if (a.prefixo && vazia(li))
            li.replaceChildren(proximoNumero(a.prefixo));
        cursorNoFim(li);
        li.scrollIntoView({ block: "center" });
        mudou("outra");
    };
    // --- Atalhos enquanto digita -----------------------------------------------------
    /** "- ", "## ", "[ ] "… no começo da linha viram o bloco. */
    const atalhoDeBloco = (linha) => {
        if (linha.nodeName !== "P" && linha.nodeName !== "LI")
            return false;
        const r = intervalo();
        if (!r?.collapsed || r.startContainer.nodeType !== Node.TEXT_NODE)
            return false;
        const antes = document.createRange();
        antes.selectNodeContents(linha);
        antes.setEnd(r.startContainer, r.startOffset);
        const digitado = textoPuro(antes.cloneContents());
        const achado = /^(#{1,4}|[-*+]|\d{1,3}[.)]|\[[ xX]?\]|>)\s$/.exec(digitado);
        if (!achado)
            return false;
        const m = achado[1];
        if (linha.nodeName === "LI" && !m.startsWith("["))
            return false;
        antes.deleteContents();
        arrumarLinha(linha);
        let novo;
        if (m.startsWith("#")) {
            novo = m === "#" && !raiz.querySelector("h1") ? h("h1") : m.length <= 2 ? h("h2") : h("h3");
            novo.append(...linha.childNodes);
            linha.replaceWith(novo);
        }
        else if (m === ">") {
            novo = linha;
            const citacao = h("blockquote");
            linha.replaceWith(citacao);
            citacao.append(linha);
        }
        else {
            novo = paraItem(linha, m.startsWith("[") ? "tarefa" : /^\d/.test(m) ? "ol" : "ul");
            novo.classList.toggle("mdu-feita", /x/i.test(m));
            if (!novo.className)
                novo.removeAttribute("class");
        }
        cursorNoInicio(novo);
        return true;
    };
    /** `código`, **negrito**, *itálico* e [link](url): ao fechar, ganham a forma. */
    const atalhoInline = () => {
        const r = intervalo();
        const no = r?.startContainer;
        if (!r?.collapsed || no?.nodeType !== Node.TEXT_NODE || no.parentElement.closest("code,pre"))
            return false;
        const antes = no.nodeValue.slice(0, r.startOffset);
        const partes = inline(antes);
        const ultima = partes[partes.length - 1];
        if (!(ultima instanceof HTMLElement))
            return false;
        const depois = document.createTextNode(INVISIVEL + no.nodeValue.slice(r.startOffset));
        // Só a última muda; o que vem antes fica como texto.
        const inteiro = [...partes.slice(0, -1).map((p) => (p instanceof Node ? p : document.createTextNode(String(p)))), ultima, depois];
        no.replaceWith(...inteiro);
        porCursor(depois, 1);
        return true;
    };
    // --- Eventos -------------------------------------------------------------------
    raiz.addEventListener("beforeinput", (e) => {
        const tipo = e.inputType;
        const linha = linhaAtual();
        if (tipo === "insertParagraph" || (tipo === "insertLineBreak" && linha?.matches("pre,td,th"))) {
            e.preventDefault();
            novaLinhaNoCursor();
        }
        else if (tipo === "historyUndo" || tipo === "historyRedo") {
            e.preventDefault();
            irParaPasso(passo + (tipo === "historyUndo" ? -1 : 1));
        }
        else if (/^delete.*Backward$/.test(tipo) && linha && noInicio(linha)) {
            if (apagarNoInicio(linha))
                e.preventDefault();
        }
        else if (/^delete.*Forward$/.test(tipo) && linha && intervalo()?.collapsed && noFim(linha)) {
            // Delete no fim de uma linha não engole uma dica, uma tabela ou a célula ao lado.
            const proximo = linha.nextElementSibling;
            if (linha.matches("td,th,pre") || ehDica(proximo) || proximo?.matches(".mdu-tabela-envoltorio,pre"))
                e.preventDefault();
        }
        else if (tipo === "formatBold" || tipo === "formatItalic") {
            e.preventDefault();
            formatar(tipo === "formatBold" ? "bold" : "italic");
        }
        else if (tipo.startsWith("format") || tipo === "insertFromDrop" || tipo === "deleteByDrag") {
            e.preventDefault(); // sublinhado, cor, arrastar: não existem no Markdown
        }
    });
    raiz.addEventListener("input", (evento) => {
        if (interno)
            return;
        const e = evento;
        tirarEstilos();
        const linha = linhaAtual();
        let transformou = false;
        if (linha && !e.isComposing && e.inputType.startsWith("insert")) {
            const ultimo = e.data?.slice(-1) ?? "";
            if (/\s/.test(ultimo))
                transformou = atalhoDeBloco(linha);
            else if (/[`*_)]/.test(ultimo))
                transformou = atalhoInline();
        }
        mudou(transformou ? "outra" : e.inputType.startsWith("delete") ? "apagar" : "digitar");
    });
    raiz.addEventListener("keydown", (e) => {
        const ctrl = e.ctrlKey || e.metaKey;
        const tecla = e.key.toLowerCase();
        if (ctrl && (tecla === "z" || tecla === "y")) {
            e.preventDefault();
            irParaPasso(passo + (tecla === "y" || e.shiftKey ? 1 : -1));
        }
        else if (ctrl && e.key === "Enter") {
            const li = linhaAtual();
            if (li?.classList.contains("mdu-tarefa")) {
                e.preventDefault();
                li.classList.toggle("mdu-feita");
                mudou("outra");
            }
        }
        else if (e.key === "Tab") {
            // Só numa célula ou num item: fora deles, Tab continua indo para o próximo campo.
            const linha = linhaAtual();
            const celula = celulaAtual();
            if (celula) {
                e.preventDefault();
                irParaCelula(celula, e.shiftKey ? "anterior" : "proxima");
                mudou("outra");
            }
            else if (linha?.nodeName === "LI") {
                let mexeu = false;
                mantendoCursor(() => ((mexeu = e.shiftKey ? diminuirRecuo(linha) : aumentarRecuo(linha)), linha));
                if (mexeu) {
                    e.preventDefault();
                    mudou("outra");
                }
            }
        }
        else if (e.key === "ArrowRight" && !ctrl && !e.shiftKey) {
            // No fim de um `código`, a seta sai dele (senão o texto seguinte entraria no código).
            const r = intervalo();
            const code = r?.startContainer.parentElement?.closest("code");
            if (r?.collapsed && code && !code.closest("pre") && r.startOffset === r.startContainer.nodeValue?.length && !code.nextSibling?.nodeValue) {
                e.preventDefault();
                code.after(INVISIVEL);
                porCursor(code.nextSibling, 1);
            }
        }
    });
    // Cliques na dica e na caixa ☐/☑ (desenhada pelo CSS no recuo do item: marca e desmarca).
    raiz.addEventListener("mousedown", (e) => {
        const naDica = e.target.closest(".mdu-dica");
        if (naDica) {
            // Clicar na orientação da seção leva para onde se escreve: a linha logo abaixo.
            e.preventDefault();
            const abaixo = naDica.nextElementSibling;
            const linha = abaixo?.matches(LINHAS) ? abaixo : abaixo?.querySelector(LINHAS);
            if (linha && blocoDe(naDica) === naDica)
                cursorNoFim(linha);
            return;
        }
        const li = e.target;
        if (!li.matches?.("li.mdu-tarefa") || e.clientX - li.getBoundingClientRect().left > Number.parseFloat(getComputedStyle(li).paddingLeft))
            return;
        e.preventDefault();
        li.classList.toggle("mdu-feita");
        mudou("outra");
    });
    const copiar = (e) => {
        const r = intervalo();
        if (!r || r.collapsed || !e.clipboardData)
            return;
        e.preventDefault();
        // Copia como Markdown: colar aqui (ou num .md) mantém a formatação.
        e.clipboardData.setData("text/plain", escreverTrecho(r.cloneContents()));
        if (e.type === "cut") {
            apagarSelecao();
            mudou("outra");
        }
    };
    raiz.addEventListener("copy", copiar);
    raiz.addEventListener("cut", copiar);
    raiz.addEventListener("paste", (e) => {
        e.preventDefault();
        // Só o texto: a formatação de fora não entra, mas Markdown colado aparece formatado.
        const texto = (e.clipboardData?.getData("text/plain") ?? "").replace(/\r\n?/g, "\n");
        if (!texto)
            return;
        apagarSelecao();
        const linha = linhaAtual();
        if (!linha)
            return;
        if (linha.nodeName === "PRE")
            inserirTexto(texto);
        else if (linha.matches("td,th"))
            inserirTexto(texto.trim().replace(/\s*\n\s*/g, " "));
        else {
            const blocos = blocosDe(texto.replace(/\n+$/, ""));
            // A leitura tira os espaços das pontas; num pedaço de frase, eles separam as palavras.
            if (blocos.length === 1 && blocos[0].nodeName === "P") {
                blocos[0].prepend(/^[ \t]*/.exec(texto)[0]);
                blocos[0].append(/[ \t]*$/.exec(texto)[0]);
                blocos[0].normalize();
            }
            colarBlocos(linha, blocos);
        }
        mudou("outra");
    });
    const colarBlocos = (linha, blocos) => {
        const primeiro = blocos[0];
        if (!primeiro)
            return;
        // Uma linha só (ou texto simples): entra no meio do texto.
        if (blocos.length === 1 && primeiro.nodeName === "P" && (linha.nodeName !== "LI" || !primeiro.querySelector("br"))) {
            const nos = [...primeiro.childNodes];
            const r = intervalo();
            if (vazia(linha))
                linha.querySelector(":scope > br")?.remove();
            r.insertNode(primeiro);
            primeiro.replaceWith(...nos);
            const ultimo = nos[nos.length - 1];
            if (ultimo.nodeType === Node.TEXT_NODE)
                porCursor(ultimo, ultimo.nodeValue.length);
            else
                porCursor(ultimo.parentNode, [...ultimo.parentNode.childNodes].indexOf(ultimo) + 1);
            return;
        }
        // Numa lista, itens e linhas coladas viram itens da mesma lista.
        if (linha.nodeName === "LI" && blocos.every((b) => ehLista(b) || b.nodeName === "P")) {
            const itens = blocos.flatMap((b) => (ehLista(b) ? [...b.children] : [h("li", null, ...b.childNodes)]));
            linha.after(...itens);
            if (vazia(linha))
                linha.remove();
            cursorNoFim(itens[itens.length - 1]);
            return;
        }
        let ancora = linha;
        if (linha.nodeName === "LI")
            ancora = blocoDe(linha);
        else if (!vazia(linha) && !noFim(linha))
            dividir(linha, h("p"));
        ancora.after(...blocos);
        if (ancora === linha && vazia(linha))
            linha.remove();
        const ultimo = blocos[blocos.length - 1];
        const linhas = ultimo.matches(LINHAS) ? [ultimo] : [...ultimo.querySelectorAll(LINHAS)];
        if (linhas.length)
            cursorNoFim(linhas[linhas.length - 1]);
    };
    // --- Barra de botões --------------------------------------------------------------
    /** O botão não tira o foco do texto (`mousedown` cancelado); a seleção continua lá. */
    const botao = (rotulo, dica, aoClicar, classe = "") => h("button", { type: "button", class: classe, title: dica, "aria-label": dica, onmousedown: (e) => e.preventDefault(), onclick: aoClicar }, rotulo);
    const tipos = {
        p: botao(t("Texto"), t("Texto comum"), () => transformar("p")),
        h2: botao(t("Seção"), t("Título de seção"), () => transformar("h2")),
        h3: botao(t("Subtítulo"), t("Subtítulo dentro da seção"), () => transformar("h3")),
        ul: botao(t("• Lista"), t("Lista com marcadores"), () => transformar("ul")),
        ol: botao(t("1. Lista"), t("Lista numerada"), () => transformar("ol")),
        tarefa: botao(t("☐ Caixa"), t("Item com caixa de marcar (clique na caixa para marcar)"), () => transformar("tarefa")),
        pre: botao(t("Bloco de código"), t("Bloco de código"), () => transformar("pre")),
    };
    const negrito = botao(h("strong", null, "B"), t("Negrito (Ctrl+B)"), () => formatar("bold"));
    const italico = botao(h("em", null, "I"), t("Itálico (Ctrl+I)"), () => formatar("italic"));
    const codigo = botao(h("code", null, "</>"), t("Código no meio do texto (nome de arquivo, comando…)"), alternarCodigo);
    const tabela = botao(t("Tabela"), t("Inserir tabela"), inserirTabela);
    const deInserir = h("div", { class: "mdu-grupo" }, tabela, tipos.pre);
    // Com o cursor numa tabela, estes tomam o lugar dos de inserir (a barra não cresce e o texto não pula).
    const daTabela = h("div", { class: "mdu-grupo", hidden: true }, botao(t("+ linha"), t("Nova linha abaixo"), () => mexerNaTabela("+linha")), botao(t("+ coluna"), t("Nova coluna à direita"), () => mexerNaTabela("+coluna")), botao(t("− linha"), t("Apagar esta linha"), () => mexerNaTabela("-linha")), botao(t("− coluna"), t("Apagar esta coluna"), () => mexerNaTabela("-coluna")));
    const desfazer = botao("↶", t("Desfazer (Ctrl+Z)"), () => irParaPasso(passo - 1));
    const refazer = botao("↷", t("Refazer (Ctrl+Y)"), () => irParaPasso(passo + 1));
    const barra = h("div", { class: "mdu-barra", role: "toolbar", "aria-label": t("Formatação") }, opcoes.atalhos?.length
        ? h("div", { class: "mdu-grupo" }, opcoes.atalhos.map((a) => botao(a.rotulo, a.dica, () => adicionarNaSecao(a), "mdu-forte")))
        : null, h("div", { class: "mdu-grupo" }, tipos.p, tipos.h2, tipos.h3), h("div", { class: "mdu-grupo" }, negrito, italico, codigo), h("div", { class: "mdu-grupo" }, tipos.ul, tipos.ol, tipos.tarefa), deInserir, daTabela, h("div", { class: "mdu-grupo" }, desfazer, refazer));
    const marcar = (el, ativo) => {
        el.classList.toggle("mdu-ativo", ativo);
        el.setAttribute("aria-pressed", String(ativo));
    };
    const atualizarBarra = () => {
        const linha = linhaAtual();
        const tipo = tipoDaLinha(linha);
        for (const [nome, el] of Object.entries(tipos))
            marcar(el, nome === tipo);
        const no = intervalo()?.startContainer;
        const el = no instanceof HTMLElement ? no : no?.parentElement;
        marcar(negrito, !!el?.closest("strong,b"));
        marcar(italico, !!el?.closest("em,i"));
        marcar(codigo, !!el?.closest("code") && tipo !== "pre");
        daTabela.hidden = !celulaAtual();
        deInserir.hidden = !daTabela.hidden;
        desfazer.disabled = passo <= 0;
        refazer.disabled = passo >= passos.length - 1;
    };
    // O evento é do documento inteiro: o editor para de ouvir quando sai da tela.
    const aoSelecionar = () => {
        if (!raiz.isConnected) {
            document.removeEventListener("selectionchange", aoSelecionar);
            return;
        }
        const r = intervalo();
        if (!r)
            return;
        guardado = r.cloneRange();
        // Desfazer a próxima mudança devolve o cursor para onde ele estava antes dela.
        if (passos[passo])
            passos[passo].cursor = lerCursor();
        atualizarBarra();
    };
    raiz.addEventListener("focus", () => document.addEventListener("selectionchange", aoSelecionar));
    // --- Início ----------------------------------------------------------------------
    const definirTexto = (md, manterDesfazer = false) => {
        carregarMarkdown(raiz, md);
        // "CA-01:" ainda sem texto: o espaço faz a escrita começar no lugar certo.
        raiz.querySelectorAll("li").forEach((li) => {
            const texto = textoDaLinha(li);
            if (texto.endsWith(":") && soNumero(texto))
                li.append(" ");
        });
        raiz.querySelectorAll("li,td,th").forEach(arrumarLinha);
        garantirLugares();
        ultimoTexto = escreverMarkdown(raiz);
        if (manterDesfazer)
            guardarPasso("outra");
        else {
            passos = [{ copia: copiarFilhos(raiz), cursor: null }];
            passo = 0;
        }
        atualizarFantasmas();
        atualizarBarra();
    };
    definirTexto(opcoes.texto ?? "");
    const elemento = h("div", { class: "mdu-visual" });
    trocar(elemento, barra, raiz);
    return { elemento, texto: () => escreverMarkdown(raiz), definirTexto };
}
