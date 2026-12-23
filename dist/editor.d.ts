/**
 * O editor de um .md: o visual (editor-visual.ts) e, para quem quiser, o texto
 * em Markdown. Os dois mexem no mesmo texto; trocar de um para o outro não perde
 * nada. Quem usa decide quando salvar.
 */
import { type AtalhoDeSecao } from "./editor-visual.js";
import { type OpcoesDeTexto } from "./textos.js";
export type ModoEditor = "visual" | "markdown";
export interface OpcoesEditor extends OpcoesDeTexto {
    /** O Markdown inicial. */
    texto?: string;
    /** O nome do documento, para leitores de tela. */
    rotulo?: string;
    /** O modo em que abre (padrão: `"visual"`). */
    modo?: ModoEditor;
    /** A cada mudança de quem escreve (dos dois modos), com o Markdown novo. */
    aoMudar?(texto: string): void;
    /** Ctrl+S (ou ⌘S). Sem isto, o atalho continua sendo o do navegador. */
    aoSalvar?(texto: string): void;
    /** Quando a pessoa troca de modo (para lembrar a escolha, por exemplo). */
    aoTrocarModo?(modo: ModoEditor): void;
    /** Botões que acrescentam um item numa seção. */
    atalhos?: AtalhoDeSecao[];
    /** Um texto de ajuda, mostrado embaixo do modo Markdown. */
    ajudaMarkdown?: HTMLElement;
}
export interface EditorMarkdown {
    /** O editor inteiro, pronto para pôr na página. */
    elemento: HTMLElement;
    /** Só os botões Visual | Markdown, para quem quer pô-los em outro lugar. */
    alternador: HTMLElement;
    /** Só a área de escrever, com a barra de botões. */
    corpo: HTMLElement;
    /** O Markdown de agora. */
    texto(): string;
    /** Troca o documento (o desfazer recomeça). Não chama `aoMudar`. */
    definirTexto(md: string): void;
    modo(): ModoEditor;
    definirModo(modo: ModoEditor): void;
}
export declare function editorMarkdown(opcoes?: OpcoesEditor): EditorMarkdown;
