import type { Saved } from "./data";

// Qué cosa guardada pide una dirección. No depende de cómo se escriba el título: vale la dirección con que se guardó o la que
// lleva su id (entero, o los 8 últimos caracteres).

export type View =
  | { tab: "home" }
  | { tab: "sheet"; id: string | null }
  | { tab: "journal"; id: string | null; chapter: string | null }
  | { tab: "wiki"; id: string | null }
  | { tab: "dice"; id: null };

const decode = (value: string) => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};
const clean = (path: string) => decode(path).toLowerCase().replace(/\/+$/, "");

/** ¿Es la dirección de una página, una ficha o un diario? (para avisar que no está guardada, sin decir por qué) */
export const wantsSomething = (pathname: string) =>
  /^\/w\/[^/]+\/(p\/|fichas\/|diario$)/.test(clean(pathname));

type Placed = { id: string; worldSlug: string; path: string };

function placedAt<T extends Placed>(all: readonly T[], pathname: string, place: "p" | "fichas") {
  const path = clean(pathname);
  const match = new RegExp(`^/w/([^/]+)/${place}/(?:.*/)?([^/]+)$`).exec(path);
  const [, world, last] = match ?? [];
  if (!world || !last) return null;
  const same = all.find((one) => clean(one.path) === path);
  if (same) return same;
  const short = /(?:^|-)([0-9a-f]{8})$/.exec(last)?.[1];
  return (
    all.find(
      (one) =>
        one.worldSlug.toLowerCase() === world &&
        (one.id === last || (short !== undefined && one.id.slice(-8) === short)),
    ) ?? null
  );
}

/** Qué abrir para una dirección; `home` si no hay nada guardado que le corresponda. */
export function viewFor(saved: Saved, pathname: string, search = ""): View {
  const sheet = placedAt(
    saved.sheets.map((row) => row.copy),
    pathname,
    "fichas",
  );
  if (sheet) return { tab: "sheet", id: sheet.id };

  const journals = saved.journals.map((row) => row.copy);
  const journal = placedAt(journals, pathname, "p");
  if (journal) {
    const chapter = new URLSearchParams(search).get("s");
    const known = journal.chapters.some((one) => one.id === chapter);
    return { tab: "journal", id: journal.id, chapter: known ? chapter : null };
  }
  for (const one of journals) {
    const chapters = one.chapters.map(({ id }) => ({ id, worldSlug: one.worldSlug, path: "" }));
    const chapter = placedAt(chapters, pathname, "p");
    if (chapter) return { tab: "journal", id: one.id, chapter: chapter.id };
  }
  const world = /^\/w\/([^/]+)\/diario$/.exec(clean(pathname))?.[1];
  const mine = world && journals.find((one) => one.worldSlug.toLowerCase() === world);
  if (mine) return { tab: "journal", id: mine.id, chapter: null };

  const page = placedAt(saved.pages, pathname, "p");
  return page ? { tab: "wiki", id: page.id } : { tab: "home" };
}
