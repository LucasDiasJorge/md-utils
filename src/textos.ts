/**
 * Os textos da tela do editor. O português é a própria frase; os outros idiomas
 * vêm daqui. `OpcoesDeTexto.textos` troca qualquer um deles.
 */

const en = {
  "+ coluna": "+ column",
  "+ linha": "+ row",
  "1. Lista": "1. List",
  "Apagar esta coluna": "Delete this column",
  "Apagar esta linha": "Delete this row",
  "Bloco de código": "Code block",
  "Código no meio do texto (nome de arquivo, comando…)": "Code within the text (file name, command…)",
  "Desfazer (Ctrl+Z)": "Undo (Ctrl+Z)",
  Documento: "Document",
  "Escreva aqui…": "Write here…",
  "Escreva o item…": "Write the item…",
  Formatação: "Formatting",
  "Inserir tabela": "Insert table",
  "Item com caixa de marcar (clique na caixa para marcar)": "Item with a checkbox (click the box to check it)",
  "Itálico (Ctrl+I)": "Italic (Ctrl+I)",
  "Lista com marcadores": "Bulleted list",
  "Lista numerada": "Numbered list",
  "Negrito (Ctrl+B)": "Bold (Ctrl+B)",
  "Nova coluna à direita": "New column to the right",
  "Nova linha abaixo": "New row below",
  "Refazer (Ctrl+Y)": "Redo (Ctrl+Y)",
  Seção: "Section",
  Subtítulo: "Subheading",
  "Subtítulo dentro da seção": "Subheading inside the section",
  Tabela: "Table",
  Texto: "Text",
  "Texto comum": "Plain text",
  "Título de seção": "Section heading",
  código: "code",
  "• Lista": "• List",
  "− coluna": "− column",
  "− linha": "− row",
  "☐ Caixa": "☐ Checkbox",
  "Modo do editor": "Editor mode",
  Visual: "Visual",
  Markdown: "Markdown",
  "Escrever direto no documento formatado": "Write directly in the formatted document",
  "Ver e editar o texto do arquivo .md": "See and edit the text of the .md file",
};

/** Uma frase do editor, em português. */
export type Frase = keyof typeof en;
export type Idioma = "pt" | "en" | "es" | "de";

const es: Record<Frase, string> = {
  "+ coluna": "+ columna",
  "+ linha": "+ fila",
  "1. Lista": "1. Lista",
  "Apagar esta coluna": "Eliminar esta columna",
  "Apagar esta linha": "Eliminar esta fila",
  "Bloco de código": "Bloque de código",
  "Código no meio do texto (nome de arquivo, comando…)": "Código dentro del texto (nombre de archivo, comando…)",
  "Desfazer (Ctrl+Z)": "Deshacer (Ctrl+Z)",
  Documento: "Documento",
  "Escreva aqui…": "Escribe aquí…",
  "Escreva o item…": "Escribe el elemento…",
  Formatação: "Formato",
  "Inserir tabela": "Insertar tabla",
  "Item com caixa de marcar (clique na caixa para marcar)": "Elemento con casilla (haz clic en la casilla para marcarla)",
  "Itálico (Ctrl+I)": "Cursiva (Ctrl+I)",
  "Lista com marcadores": "Lista con viñetas",
  "Lista numerada": "Lista numerada",
  "Negrito (Ctrl+B)": "Negrita (Ctrl+B)",
  "Nova coluna à direita": "Nueva columna a la derecha",
  "Nova linha abaixo": "Nueva fila debajo",
  "Refazer (Ctrl+Y)": "Rehacer (Ctrl+Y)",
  Seção: "Sección",
  Subtítulo: "Subtítulo",
  "Subtítulo dentro da seção": "Subtítulo dentro de la sección",
  Tabela: "Tabla",
  Texto: "Texto",
  "Texto comum": "Texto normal",
  "Título de seção": "Título de sección",
  código: "código",
  "• Lista": "• Lista",
  "− coluna": "− columna",
  "− linha": "− fila",
  "☐ Caixa": "☐ Casilla",
  "Modo do editor": "Modo del editor",
  Visual: "Visual",
  Markdown: "Markdown",
  "Escrever direto no documento formatado": "Escribir directamente en el documento con formato",
  "Ver e editar o texto do arquivo .md": "Ver y editar el texto del archivo .md",
};

const de: Record<Frase, string> = {
  "+ coluna": "+ Spalte",
  "+ linha": "+ Zeile",
  "1. Lista": "1. Liste",
  "Apagar esta coluna": "Diese Spalte löschen",
  "Apagar esta linha": "Diese Zeile löschen",
  "Bloco de código": "Codeblock",
  "Código no meio do texto (nome de arquivo, comando…)": "Code im Text (Dateiname, Befehl…)",
  "Desfazer (Ctrl+Z)": "Rückgängig (Strg+Z)",
  Documento: "Dokument",
  "Escreva aqui…": "Hier schreiben…",
  "Escreva o item…": "Eintrag eingeben…",
  Formatação: "Formatierung",
  "Inserir tabela": "Tabelle einfügen",
  "Item com caixa de marcar (clique na caixa para marcar)": "Eintrag mit Kästchen (zum Anhaken auf das Kästchen klicken)",
  "Itálico (Ctrl+I)": "Kursiv (Strg+I)",
  "Lista com marcadores": "Aufzählung",
  "Lista numerada": "Nummerierte Liste",
  "Negrito (Ctrl+B)": "Fett (Strg+B)",
  "Nova coluna à direita": "Neue Spalte rechts",
  "Nova linha abaixo": "Neue Zeile darunter",
  "Refazer (Ctrl+Y)": "Wiederholen (Strg+Y)",
  Seção: "Abschnitt",
  Subtítulo: "Unterüberschrift",
  "Subtítulo dentro da seção": "Unterüberschrift im Abschnitt",
  Tabela: "Tabelle",
  Texto: "Text",
  "Texto comum": "Normaler Text",
  "Título de seção": "Abschnittsüberschrift",
  código: "Code",
  "• Lista": "• Liste",
  "− coluna": "− Spalte",
  "− linha": "− Zeile",
  "☐ Caixa": "☐ Kästchen",
  "Modo do editor": "Editormodus",
  Visual: "Visuell",
  Markdown: "Markdown",
  "Escrever direto no documento formatado": "Direkt im formatierten Dokument schreiben",
  "Ver e editar o texto do arquivo .md": "Den Text der .md-Datei ansehen und bearbeiten",
};

const IDIOMAS: Record<Idioma, Partial<Record<Frase, string>>> = { pt: {}, en, es, de };

export interface OpcoesDeTexto {
  /** O idioma dos botões e das dicas (padrão: `"pt"`). */
  idioma?: Idioma;
  /** Troca frases, ou completa um idioma que não existe aqui. */
  textos?: Partial<Record<Frase, string>>;
}

/** "en-US" → "en". O que não existe aqui vira português. */
export function idiomaDe(codigo: string | null | undefined): Idioma {
  const curto = (codigo ?? "").slice(0, 2).toLowerCase();
  return curto in IDIOMAS ? (curto as Idioma) : "pt";
}

export function tradutor({ idioma = "pt", textos = {} }: OpcoesDeTexto): (frase: Frase) => string {
  return (frase) => textos[frase] ?? IDIOMAS[idioma]?.[frase] ?? frase;
}
