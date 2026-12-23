/**
 * O editor de um .md: o visual (editor-visual.ts) e, para quem quiser, o texto
 * em Markdown. Os dois mexem no mesmo texto; trocar de um para o outro não perde
 * nada. Quem usa decide quando salvar.
 */
import { h } from "./dom.js";
import { editorVisual } from "./editor-visual.js";
import { tradutor } from "./textos.js";
export function editorMarkdown(opcoes = {}) {
    const t = tradutor(opcoes);
    const inicial = opcoes.texto ?? "";
    const visual = editorVisual({ ...opcoes, texto: inicial, aoMudar: (md) => opcoes.aoMudar?.(md) });
    const area = h("textarea", { class: "mdu-fonte", spellcheck: "false", "aria-label": opcoes.rotulo ?? t("Documento") });
    area.addEventListener("input", () => opcoes.aoMudar?.(textoDaArea()));
    // O <textarea> troca CRLF por LF: guardamos o original, para só mudar o que foi editado.
    let original = "";
    let naArea = "";
    const porNaArea = (md) => {
        original = md;
        area.value = md;
        naArea = area.value;
    };
    const textoDaArea = () => (area.value === naArea ? original : original.includes("\r\n") ? area.value.replace(/\n/g, "\r\n") : area.value);
    porNaArea(inicial);
    let atual = opcoes.modo ?? "visual";
    const texto = () => (atual === "visual" ? visual.texto() : textoDaArea());
    const corpo = h("div", { class: "mdu-corpo" });
    const alternador = h("div", { class: "mdu-modos", role: "group", "aria-label": t("Modo do editor") });
    const botao = (qual, rotulo, dica) => h("button", { type: "button", title: dica, onclick: () => escolher(qual) }, rotulo);
    const botoes = {
        visual: botao("visual", t("Visual"), t("Escrever direto no documento formatado")),
        markdown: botao("markdown", t("Markdown"), t("Ver e editar o texto do arquivo .md")),
    };
    alternador.append(botoes.visual, botoes.markdown);
    const mostrar = () => {
        corpo.replaceChildren(...(atual === "visual" ? [visual.elemento] : [area, ...(opcoes.ajudaMarkdown ? [opcoes.ajudaMarkdown] : [])]));
        for (const [qual, el] of Object.entries(botoes)) {
            el.classList.toggle("mdu-escolhido", qual === atual);
            el.setAttribute("aria-pressed", String(qual === atual));
        }
    };
    const definirModo = (novo) => {
        if (novo === atual)
            return;
        const md = texto();
        // Só recarrega o outro lado se o texto mudou por aqui (mantém o desfazer dele).
        if (novo === "visual" && md !== visual.texto())
            visual.definirTexto(md, true);
        if (novo === "markdown" && md !== textoDaArea())
            porNaArea(md);
        atual = novo;
        mostrar();
    };
    const escolher = (novo) => {
        if (novo === atual)
            return;
        definirModo(novo);
        opcoes.aoTrocarModo?.(novo);
    };
    const definirTexto = (md) => {
        if (md === texto())
            return;
        visual.definirTexto(md);
        porNaArea(md);
    };
    mostrar();
    const elemento = h("div", { class: "mdu-editor" }, alternador, corpo);
    corpo.addEventListener("keydown", (e) => {
        if (opcoes.aoSalvar && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "s") {
            e.preventDefault();
            opcoes.aoSalvar(texto());
        }
    });
    return { elemento, alternador, corpo, texto, definirTexto, modo: () => atual, definirModo };
}
