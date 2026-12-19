import { IMPORT_LIMITS } from "./format";

// Parte un texto largo en notas de hasta `max` caracteres SIN perder ninguno (salvo la línea del
// título, que pasa a ser el título de la nota): primero por títulos («=== TÍTULO ===» o «# …»),
// después por párrafos y, si un párrafo solo ya pasa el tope, por línea o espacio.

export type Note = { title: string; text: string };

const HEADING = /^(?:===\s*(.+?)\s*===|#{1,6}\s+(.+?))\s*$/;
// Una línea más larga no es un título: se descarta antes de aplicar la expresión (en un texto de
// 200 KB una línea de espacios la haría retroceder muchísimo)
const MAX_HEADING_LINE = IMPORT_LIMITS.name + 20;

/** Corta `text` en pedazos de hasta `max`, prefiriendo salto de línea y después espacio. */
function hardCut(text: string, max: number): string[] {
  const pieces: string[] = [];
  let rest = text;
  while (rest.length > max) {
    const window = rest.slice(0, max);
    const at = Math.max(window.lastIndexOf("\n"), window.lastIndexOf(" "));
    // Un corte muy al principio deja pedazos diminutos: mejor cortar justo en el tope
    const cut = at > max / 2 ? at + 1 : max;
    pieces.push(rest.slice(0, cut));
    rest = rest.slice(cut);
  }
  if (rest) pieces.push(rest);
  return pieces;
}

/** Junta párrafos (con sus separadores) hasta el tope. */
function byParagraphs(text: string, max: number): string[] {
  const pieces: string[] = [];
  let current = "";
  for (const part of text.split(/(\n[ \t]*\n)/)) {
    if (current.length + part.length <= max) {
      current += part;
      continue;
    }
    if (current) pieces.push(current);
    current = "";
    if (part.length <= max) current = part;
    else {
      const cuts = hardCut(part, max);
      current = cuts.pop() ?? "";
      pieces.push(...cuts);
    }
  }
  if (current) pieces.push(current);
  return pieces;
}

const withPart = (title: string, index: number, total: number) =>
  total === 1
    ? title
    : `${title ? title.slice(0, IMPORT_LIMITS.name - 8) : ""} (${index + 1}/${total})`.trim();

/** Un texto (con título opcional) en una o más notas de hasta `max`. */
export function splitText(
  fullTitle: string,
  fullText: string,
  max: number = IMPORT_LIMITS.noteText,
): Note[] {
  // Un título de más de 120 se recorta y el completo pasa al principio del texto
  const long = fullTitle.length > IMPORT_LIMITS.name;
  const title = long ? fullTitle.slice(0, IMPORT_LIMITS.name) : fullTitle;
  const text = long ? `${fullTitle}\n\n${fullText}` : fullText;
  if (text.length <= max) return text.trim() === "" && title === "" ? [] : [{ title, text }];
  // Por títulos
  const sections: Note[] = [];
  let current: Note = { title, text: "" };
  for (const line of text.split(/(?<=\n)/)) {
    const bare = line.replace(/\r?\n$/, "");
    const heading = bare.length <= MAX_HEADING_LINE ? HEADING.exec(bare) : null;
    const headingTitle = heading?.[1] ?? heading?.[2] ?? "";
    if (heading && headingTitle.length <= IMPORT_LIMITS.name) {
      if (current.text !== "" || current.title !== "") sections.push(current);
      current = { title: headingTitle, text: "" };
    } else current.text += line;
  }
  sections.push(current);
  return sections.flatMap((section) => {
    const pieces = section.text.length <= max ? [section.text] : byParagraphs(section.text, max);
    return pieces.map((piece, index) => ({
      title: withPart(section.title, index, pieces.length),
      text: piece,
    }));
  });
}

/** La lista final de notas desde lo que devolvió la IA (texto o lista), sin pasar el tope de cada una. */
export function toNotes(raw: string | { titulo: string; texto: string }[]): Note[] {
  if (typeof raw === "string") return splitText("", raw);
  return raw.flatMap((note) => splitText(note.titulo, note.texto));
}
