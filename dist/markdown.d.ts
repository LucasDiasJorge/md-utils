/**
 * Um leitor de Markdown pequeno, para ver um .md formatado.
 *
 * Cobre o que se usa em documentos: títulos, parágrafos, listas (com caixas [ ] e [x],
 * numeradas e uma dentro da outra), citações, blocos de código, tabelas, linha
 * horizontal, `código`, **negrito**, *itálico* e [links](url). Comentários
 * <!-- --> somem ao ver e viram dicas ao editar.
 *
 * Seguro por construção: monta elementos com `h()` e põe texto como texto. Nada
 * do arquivo vira HTML, então um .md não consegue injetar script na tela.
 *
 * Dois usos, a mesma leitura:
 * - `renderizarMarkdown`: só para ver;
 * - `lerParaEditar`: para o editor visual. Aí os comentários
 *   aparecem como dica, a quebra de linha é mantida e cada bloco é anotado com o
 *   trecho do arquivo de onde veio (veja markdown-escrever.ts).
 */
import { type Filho } from "./dom.js";
/** Desenha o Markdown dentro de um `<div class="markdown">`. */
export declare function renderizarMarkdown(md: string): HTMLElement;
/** De onde um elemento veio no arquivo. */
export interface Trecho {
    el: HTMLElement;
    /** O texto exato, como está no arquivo. */
    fonte: string;
    /** A posição entre os irmãos (0 = o primeiro). */
    ordem: number;
    /** O que separa este bloco do anterior (quebras e linhas vazias). */
    espaco: string;
}
/**
 * O que a leitura para editar guarda. Cada comentário vira uma marca de um
 * caractere especial + número: assim ele passa inteiro pela leitura linha a
 * linha, mesmo ocupando várias.
 */
export interface Leitura {
    comentarios: string[];
    trechos: Trecho[];
    /** O que sobra depois do último bloco (normalmente só a quebra final). */
    cauda: string;
}
/** Lê o Markdown para o editor visual. */
export declare function lerParaEditar(md: string): {
    blocos: HTMLElement[];
    leitura: Leitura;
};
/** "| a | b |" → ["a", "b"] */
export declare function celulas(linha: string): string[];
export declare function inline(texto: string, leitura?: Leitura | null): Filho[];
