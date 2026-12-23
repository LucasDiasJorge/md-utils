/**
 * Ajudantes para montar HTML com TypeScript, sem framework.
 *
 * A peça principal é `h(tag, propriedades, ...filhos)`, que cria um elemento:
 *
 *   h("button", { class: "botao", onclick: () => salvar() }, "Salvar")
 *
 * vira `<button class="botao">Salvar</button>` com o clique ligado. Texto é
 * sempre inserido como texto (nunca como HTML), então um .md não consegue
 * injetar código na página.
 */
/** O que pode ser filho de um elemento. `null`/`false` são ignorados (útil em `cond && h(...)`). */
export type Filho = Node | string | number | null | undefined | false | Filho[];
/** Propriedades: atributos HTML, `class`, e eventos `on<nome>`. */
export type Props = Record<string, unknown>;
/**
 * Cria um elemento. O tipo de retorno acompanha a tag: `h("input")` devolve
 * `HTMLInputElement`, então `.value` existe sem conversão.
 */
export declare function h<K extends keyof HTMLElementTagNameMap>(tag: K, props?: Props | null, ...filhos: Filho[]): HTMLElementTagNameMap[K];
/** Troca todo o conteúdo de um elemento. */
export declare function trocar(el: Element, ...filhos: Filho[]): void;
