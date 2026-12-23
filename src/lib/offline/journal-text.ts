import type { JSONContent } from "@tiptap/core";

// Pasar del texto que se escribe sin conexión a los bloques del diario, y al revés (T6b). Funciones puras: las usan el
// servidor, al armar la copia y al recibir lo escrito, y la app sin conexión, para mostrarlo. De TipTap solo entran tipos.

export type LineType =
  | "paragraph"
  | "heading_1"
  | "heading_2"
  | "heading_3"
  | "quote"
  | "bulleted_item"
  | "numbered_item"
  | "todo_item";
export type JournalLine = { type: LineType; text: string };

/** Los mismos atajos que el editor de la web (lib/blocks/text-blocks.ts), al principio de una línea. */
const PREFIXES: readonly [RegExp, LineType][] = [
  [/^###\s+/, "heading_3"],
  [/^##\s+/, "heading_2"],
  [/^#\s+/, "heading_1"],
  [/^[-*•]\s+/, "bulleted_item"],
  [/^\d{1,3}[.)]\s+/, "numbered_item"],
  [/^\[\s?\]\s+/, "todo_item"],
  [/^>\s+/, "quote"],
];

/** Lo escrito, línea por línea: cada una es un párrafo, un título o un elemento de lista. Las líneas en blanco se van. */
export function journalLines(text: string): JournalLine[] {
  return text.split(/\r?\n/).flatMap((raw): JournalLine[] => {
    const line = raw.trim();
    if (!line) return [];
    const [prefix, type] = PREFIXES.find(([start]) => start.test(line)) ?? [];
    const rest = prefix ? line.replace(prefix, "") : line;
    return rest && type ? [{ type, text: rest }] : [{ type: "paragraph", text: line }];
  });
}

type Mark = NonNullable<JSONContent["marks"]>[number];
/** Una letra con su formato, o un salto: de línea (`hard`) o de párrafo. */
type Piece = { char: string; marks: Mark[]; hard?: boolean };

const isParagraph = (node: JSONContent) => node.type === "paragraph";
const inline = (doc: JSONContent) => (doc.content ?? []).flatMap((node) => node.content ?? []);

/** ¿Es solo texto, con o sin formato? Lo que lleva una mención o un botón de dados se lee, pero no se cambia sin conexión. */
export const isPlainDoc = (doc: JSONContent) =>
  (doc.content ?? []).every(isParagraph) &&
  inline(doc).every((node) => node.type === "text" || node.type === "hardBreak");

function piecesOf(doc: JSONContent): Piece[] {
  return (doc.content ?? []).flatMap((paragraph, index) => [
    ...(index > 0 ? [{ char: "\n", marks: [] }] : []),
    ...(paragraph.content ?? []).flatMap((node): Piece[] =>
      node.type === "hardBreak"
        ? [{ char: "\n", marks: [], hard: true }]
        : [...(node.text ?? "")].map((char) => ({ char, marks: node.marks ?? [] })),
    ),
  ]);
}

const sameMarks = (a: Mark[], b: Mark[]) => JSON.stringify(a) === JSON.stringify(b);

function docOfPieces(pieces: readonly Piece[]): JSONContent {
  const paragraphs: JSONContent[][] = [[]];
  let last: Piece | null = null;
  for (const piece of pieces) {
    const current = paragraphs.at(-1)!;
    const node = current.at(-1);
    if (piece.char === "\n" && !piece.hard) paragraphs.push([]);
    else if (piece.hard) current.push({ type: "hardBreak" });
    else if (node?.type === "text" && last && sameMarks(last.marks, piece.marks))
      node.text += piece.char;
    else
      current.push({
        type: "text",
        text: piece.char,
        ...(piece.marks.length ? { marks: piece.marks } : {}),
      });
    last = piece;
  }
  return {
    type: "doc",
    content: paragraphs.map((content) => ({
      type: "paragraph",
      ...(content.length ? { content } : {}),
    })),
  };
}

export const docOfText = (text: string): JSONContent =>
  docOfPieces([...text.replace(/\r\n/g, "\n")].map((char) => ({ char, marks: [] })));

/** Hasta dónde se compara palabra por palabra (antes × después); más allá, lo del medio cuenta como todo nuevo. */
const MAX_COMPARED = 1_000_000;

const wordsOf = (chars: readonly string[]) => chars.join("").match(/[\p{L}\p{N}]+|[^]/gu) ?? [];

/** Qué palabras de `after` ya estaban en `before`: para cada una, en qué lugar, o -1 si es nueva. */
function keptWords(before: readonly string[], after: readonly string[]): number[] {
  const kept = after.map(() => -1);
  if (before.length * after.length > MAX_COMPARED) return kept;
  // La subsecuencia común más larga, desde el final
  const width = after.length + 1;
  const longest = new Uint16Array((before.length + 1) * width);
  for (let i = before.length - 1; i >= 0; i -= 1)
    for (let j = after.length - 1; j >= 0; j -= 1)
      longest[i * width + j] =
        before[i] === after[j]
          ? longest[(i + 1) * width + j + 1]! + 1
          : Math.max(longest[(i + 1) * width + j]!, longest[i * width + j + 1]!);
  for (let i = 0, j = 0; i < before.length && j < after.length;) {
    if (before[i] === after[j]) kept[j++] = i++;
    else if (longest[(i + 1) * width + j]! >= longest[i * width + j + 1]!) i += 1;
    else j += 1;
  }
  return kept;
}

/** El documento con otro texto, sin perder la negrita ni los enlaces de lo que no cambió. */
export function withText(doc: JSONContent, text: string): JSONContent {
  const before = piecesOf(doc);
  const after = [...text.replace(/\r\n/g, "\n")];
  let start = 0;
  while (start < before.length && start < after.length && before[start]!.char === after[start])
    start += 1;
  let end = 0;
  while (
    end < before.length - start &&
    end < after.length - start &&
    before[before.length - 1 - end]!.char === after[after.length - 1 - end]
  )
    end += 1;

  // Lo del medio, palabra por palabra: puede haber más de un cambio
  const oldWords = wordsOf(before.slice(start, before.length - end).map((piece) => piece.char));
  const newWords = wordsOf(after.slice(start, after.length - end));
  const starts: number[] = [];
  let at = start;
  for (const word of oldWords) {
    starts.push(at);
    at += [...word].length;
  }
  const kept = keptWords(oldWords, newWords);
  const middle = newWords.flatMap((word, index): (Piece | string)[] => {
    const from = kept[index]!;
    return from < 0 ? [...word] : before.slice(starts[from]!, starts[from]! + [...word].length);
  });

  // Lo nuevo toma el formato de lo que lo rodea, solo si es el mismo de los dos lados
  const all = [...before.slice(0, start), ...middle, ...before.slice(before.length - end)];
  const pieces: Piece[] = [];
  let left: Piece | undefined;
  for (let index = 0; index < all.length;) {
    const one = all[index]!;
    if (typeof one !== "string") {
      pieces.push(one);
      left = one;
      index += 1;
      continue;
    }
    let next = index;
    while (typeof all[next] === "string") next += 1;
    const right = all[next] as Piece | undefined;
    const marks = left && right && sameMarks(left.marks, right.marks) ? left.marks : [];
    for (; index < next; index += 1) pieces.push({ char: all[index] as string, marks });
  }
  return docOfPieces(pieces);
}
