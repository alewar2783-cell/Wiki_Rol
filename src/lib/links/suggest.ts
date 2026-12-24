import type { JSONContent } from "@tiptap/core";

// «Linkear páginas»: qué palabras de lo escrito son el nombre de otra tarjeta. Lógica pura, sin pantalla ni base.

/** Una página que se puede enlazar. Solo entran las que ve quien escribe. */
export type LinkTarget = {
  id: string;
  title: string;
  icon: string | null;
  aliases: string[];
  /** La carpeta donde está, para distinguir dos con el mismo nombre. */
  folder: string | null;
  /** No todos la ven (solo se sabe siendo el GM): a quien no la ve, el enlace le dice «???». */
  restricted: boolean;
};

export type LinkSuggestion = {
  blockId: string;
  /** Lo escrito, tal cual: el enlace se sigue leyendo así. */
  text: string;
  before: string;
  after: string;
  /** Casi siempre una; más si hay varias tarjetas con ese nombre. */
  targets: LinkTarget[];
};

type Block = { id: string; doc: JSONContent };

const MIN_LENGTH = 3;
const MAX_TARGETS = 4;
const CONTEXT = 60;
const ARTICLE = /^(?:el|la|los|las|un|una|the) (?=.{4})/;
/** Ocupa el lugar de lo que no es texto (una mención, un botón de dados) o no se debe tocar (un enlace, código). */
const GAP = "\uFFFC";

/** Una letra sin tilde ni mayúscula. Siempre devuelve una sola, para que las posiciones no se corran. */
const fold = (char: string) =>
  char
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .charAt(0) || char;
const foldAll = (text: string) => text.replace(/[\s\S]/g, fold);
const nameKey = (text: string) => foldAll(text.normalize("NFC").replace(/\s+/g, " ").trim());

const isWord = (char: string | undefined) => char !== undefined && /[\p{L}\p{N}]/u.test(char);

/** El texto de un bloque con un carácter por posición del editor: así un hallazgo dice dónde está. */
function lineOf(doc: JSONContent): string {
  return (doc.content?.[0]?.content ?? [])
    .map((node) => {
      if (node.type !== "text") return GAP;
      const text = node.text ?? "";
      const fixed = node.marks?.some((mark) => mark.type === "link" || mark.type === "code");
      return fixed ? GAP.repeat(text.length) : text;
    })
    .join("");
}

/** Las páginas ya enlazadas en un bloque. */
function linkedIn(doc: JSONContent): string[] {
  return (doc.content?.[0]?.content ?? []).flatMap((node) =>
    node.type === "mention" && typeof node.attrs?.page_id === "string" ? [node.attrs.page_id] : [],
  );
}

type Names = { byName: Map<string, LinkTarget[]>; lengths: number[] };

function namesOf(targets: readonly LinkTarget[]): Names {
  const byName = new Map<string, LinkTarget[]>();
  const add = (name: string, target: LinkTarget) => {
    if (name.length < MIN_LENGTH) return;
    const list = byName.get(name) ?? [];
    if (!list.includes(target)) byName.set(name, [...list, target]);
  };
  for (const target of targets) {
    for (const name of [target.title, ...target.aliases].map(nameKey)) {
      add(name, target);
      // «El Reino Principal» también se escribe «del Reino Principal»
      add(name.replace(ARTICLE, ""), target);
    }
  }
  const lengths = [...new Set([...byName.keys()].map((name) => name.length))];
  return { byName, lengths: lengths.sort((a, b) => b - a) };
}

type Found = { from: number; to: number; targets: LinkTarget[] };

/** Los nombres que aparecen en un texto, enteros y sin superponerse: si dos se pisan, gana el más largo. */
function findNames(line: string, { byName, lengths }: Names): Found[] {
  const folded = foldAll(line);
  const all: Found[] = [];
  for (let from = 0; from < folded.length; from += 1) {
    if (!isWord(folded[from]) || isWord(folded[from - 1])) continue;
    const length = lengths.find(
      (size) => !isWord(folded[from + size]) && byName.has(folded.slice(from, from + size)),
    );
    if (length === undefined) continue;
    const to = from + length;
    all.push({ from, to, targets: byName.get(folded.slice(from, to)) ?? [] });
  }
  const kept: Found[] = [];
  for (const one of all.sort((a, b) => b.to - b.from - (a.to - a.from) || a.from - b.from)) {
    if (kept.every((other) => one.to <= other.from || one.from >= other.to)) kept.push(one);
  }
  return kept.sort((a, b) => a.from - b.from);
}

/**
 * Qué enlazar en una página: cada tarjeta una sola vez, donde aparece primero, y ninguna que ya esté enlazada (ni la propia
 * página). Primero las escritas como nombre propio o de varias palabras; al final las que pueden ser una palabra común.
 */
export function suggestLinks(
  blocks: readonly Block[],
  targets: readonly LinkTarget[],
  pageId: string,
): LinkSuggestion[] {
  const done = new Set([pageId, ...blocks.flatMap((block) => linkedIn(block.doc))]);
  const names = namesOf(targets.filter((target) => !done.has(target.id)));
  const sure: LinkSuggestion[] = [];
  const maybe: LinkSuggestion[] = [];
  for (const block of blocks) {
    const line = lineOf(block.doc);
    for (const { from, to, targets: all } of findNames(line, names)) {
      const open = all.filter((target) => !done.has(target.id)).slice(0, MAX_TARGETS);
      if (open.length === 0) continue;
      for (const target of open) done.add(target.id);
      const text = line.slice(from, to);
      const common = !text.includes(" ") && text.charAt(0) === text.charAt(0).toLowerCase();
      const clean = (piece: string) => piece.replaceAll(GAP, "…");
      (common ? maybe : sure).push({
        blockId: block.id,
        text,
        before: clean(line.slice(Math.max(0, from - CONTEXT), from)),
        after: clean(line.slice(to, to + CONTEXT)),
        targets: open,
      });
    }
  }
  return [...sure, ...maybe];
}

/** Dónde está ahora ese texto en su bloque (posiciones del editor), o null si ya no está: se busca al enlazar. */
export function locate(doc: JSONContent, text: string): { from: number; to: number } | null {
  const line = lineOf(doc);
  for (let at = line.indexOf(text); at >= 0; at = line.indexOf(text, at + 1)) {
    if (!isWord(line[at - 1]) && !isWord(line[at + text.length])) {
      return { from: at + 1, to: at + 1 + text.length }; // +1: el párrafo que envuelve el texto
    }
  }
  return null;
}
