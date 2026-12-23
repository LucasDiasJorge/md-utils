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
/** O caractere invisível que o editor usa para o cursor sair de um `código`. */
export declare const INVISIVEL = "\u200B";
/** Põe o Markdown, formatado e editável, dentro de `raiz`. */
export declare function carregarMarkdown(raiz: HTMLElement, md: string): void;
/** Blocos novos (sem origem no arquivo), para colar dentro de um documento. */
export declare function blocosDe(md: string): HTMLElement[];
/** O Markdown do documento, como deve ir para o arquivo. */
export declare function escreverMarkdown(raiz: HTMLElement): string;
/** Copia os filhos de `de` com as origens deles (o desfazer guarda e devolve cópias). */
export declare function copiarFilhos(de: ParentNode): DocumentFragment;
/** O Markdown de um pedaço selecionado (para copiar). */
export declare function escreverTrecho(pedaco: DocumentFragment): string;
export declare function ehBloco(no: Node): no is HTMLElement;
/** Os nós de texto do item (o que vem antes de uma lista de dentro). */
export declare function parteInline(el: HTMLElement): Node[];
/** O texto como está, com cada `<br>` virando quebra. */
export declare function textoPuro(no: Node): string;
