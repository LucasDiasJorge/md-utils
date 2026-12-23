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
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props | null = null, ...filhos: Filho[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [chave, valor] of Object.entries(props ?? {})) {
    if (valor === null || valor === undefined || valor === false) continue;
    if (chave.startsWith("on") && typeof valor === "function") {
      // onclick → addEventListener("click", ...)
      el.addEventListener(chave.slice(2), valor as EventListener);
    } else if (chave === "class") {
      el.className = String(valor);
    } else if (chave === "value" || chave === "checked") {
      // value/checked são propriedades vivas, não só atributos.
      (el as unknown as Record<string, unknown>)[chave] = valor;
    } else if (valor === true) {
      el.setAttribute(chave, "");
    } else {
      el.setAttribute(chave, String(valor));
    }
  }
  anexar(el, filhos);
  return el;
}

function anexar(pai: Node, filhos: Filho[]): void {
  for (const filho of filhos) {
    if (filho === null || filho === undefined || filho === false) continue;
    if (Array.isArray(filho)) anexar(pai, filho);
    else if (filho instanceof Node) pai.appendChild(filho);
    else pai.appendChild(document.createTextNode(String(filho)));
  }
}

/** Troca todo o conteúdo de um elemento. */
export function trocar(el: Element, ...filhos: Filho[]): void {
  el.replaceChildren();
  anexar(el, filhos);
}
