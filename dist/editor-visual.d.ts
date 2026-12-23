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
import { type OpcoesDeTexto } from "./textos.js";
/** Um botão que acrescenta um item no fim de uma seção (ex.: "+ Tarefa"). */
export interface AtalhoDeSecao {
    rotulo: string;
    /** O que aparece ao passar o mouse. */
    dica: string;
    /** O título da seção no arquivo (`## <secao>`). É criada no fim, se faltar. */
    secao: string;
    /** Item com caixa de marcar (`- [ ]`)? */
    tarefa?: boolean;
    /**
     * Numera os itens: com `"CA-"`, o item começa com `CA-01: `, e Enter no fim de
     * um deles abre o próximo já numerado.
     */
    prefixo?: string;
    /** O texto em cinza do item numerado ainda vazio. */
    ajuda?: string;
}
export interface OpcoesVisual extends OpcoesDeTexto {
    texto?: string;
    /** O nome do documento, para leitores de tela. */
    rotulo?: string;
    aoMudar?(texto: string): void;
    atalhos?: AtalhoDeSecao[];
}
export interface EditorVisual {
    elemento: HTMLElement;
    texto(): string;
    /** Troca o documento. O desfazer recomeça, a não ser com `manterDesfazer`. */
    definirTexto(md: string, manterDesfazer?: boolean): void;
}
export declare function editorVisual(opcoes?: OpcoesVisual): EditorVisual;
