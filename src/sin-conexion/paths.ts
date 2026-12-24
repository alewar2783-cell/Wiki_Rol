import { cleanPath, placedAt } from "@/lib/offline/placed";
import type { Saved } from "./data";

// Qué cosa guardada pide una dirección.

export type View =
  | { tab: "home" }
  | { tab: "sheet"; id: string | null }
  | { tab: "journal"; id: string | null; chapter: string | null }
  /** `group`: solo las páginas de esa sección. */
  | { tab: "wiki"; id: string | null; group?: string }
  | { tab: "dice"; id: null };

/** ¿Es la dirección de una página, una ficha o un diario? (para avisar que no está guardada, sin decir por qué) */
export const wantsSomething = (pathname: string) =>
  /^\/w\/[^/]+\/(p\/|fichas\/|diario$)/.test(cleanPath(pathname));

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
  const world = /^\/w\/([^/]+)\/diario$/.exec(cleanPath(pathname))?.[1];
  const mine = world && journals.find((one) => one.worldSlug.toLowerCase() === world);
  if (mine) return { tab: "journal", id: mine.id, chapter: null };

  const page = placedAt(saved.pages, pathname, "p");
  return page ? { tab: "wiki", id: page.id } : { tab: "home" };
}
