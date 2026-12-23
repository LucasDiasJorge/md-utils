/**
 * Os textos da tela do editor. O português é a própria frase; os outros idiomas
 * vêm daqui. `OpcoesDeTexto.textos` troca qualquer um deles.
 */
declare const en: {
    "+ coluna": string;
    "+ linha": string;
    "1. Lista": string;
    "Apagar esta coluna": string;
    "Apagar esta linha": string;
    "Bloco de c\u00F3digo": string;
    "C\u00F3digo no meio do texto (nome de arquivo, comando\u2026)": string;
    "Desfazer (Ctrl+Z)": string;
    Documento: string;
    "Escreva aqui\u2026": string;
    "Escreva o item\u2026": string;
    Formatação: string;
    "Inserir tabela": string;
    "Item com caixa de marcar (clique na caixa para marcar)": string;
    "It\u00E1lico (Ctrl+I)": string;
    "Lista com marcadores": string;
    "Lista numerada": string;
    "Negrito (Ctrl+B)": string;
    "Nova coluna \u00E0 direita": string;
    "Nova linha abaixo": string;
    "Refazer (Ctrl+Y)": string;
    Seção: string;
    Subtítulo: string;
    "Subt\u00EDtulo dentro da se\u00E7\u00E3o": string;
    Tabela: string;
    Texto: string;
    "Texto comum": string;
    "T\u00EDtulo de se\u00E7\u00E3o": string;
    código: string;
    "\u2022 Lista": string;
    "\u2212 coluna": string;
    "\u2212 linha": string;
    "\u2610 Caixa": string;
    "Modo do editor": string;
    Visual: string;
    Markdown: string;
    "Escrever direto no documento formatado": string;
    "Ver e editar o texto do arquivo .md": string;
};
/** Uma frase do editor, em português. */
export type Frase = keyof typeof en;
export type Idioma = "pt" | "en" | "es" | "de";
export interface OpcoesDeTexto {
    /** O idioma dos botões e das dicas (padrão: `"pt"`). */
    idioma?: Idioma;
    /** Troca frases, ou completa um idioma que não existe aqui. */
    textos?: Partial<Record<Frase, string>>;
}
/** "en-US" → "en". O que não existe aqui vira português. */
export declare function idiomaDe(codigo: string | null | undefined): Idioma;
export declare function tradutor({ idioma, textos }: OpcoesDeTexto): (frase: Frase) => string;
export {};
