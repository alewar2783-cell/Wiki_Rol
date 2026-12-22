import { generateKeyBetween } from "fractional-indexing";
import type { MovableNode, Move } from "@/lib/tree-move";

// «Sin agrupar»: lo que no está en ninguna carpeta. Es solo una forma de dibujar la lista, no una carpeta de la base. Recibe
// lo que la persona ya ve, así que sus tipos y cuentas no dicen nada de lo oculto.

/** Un lienzo o un árbol de relaciones: no va dentro de carpetas. */
export type LooseBoard = { id: string; title: string; href: string; kind: "canvas" | "tree" };
/** Qué páginas sueltas llevan un audio o una imagen (en los bloques que ve quien mira). */
export type LooseMedia = { audio: string[]; image: string[] };
export type LooseExtras = { boards: LooseBoard[]; media: LooseMedia };

export const noExtras: LooseExtras = { boards: [], media: { audio: [], image: [] } };

export const LOOSE_KINDS = ["page", "canvas", "tree", "audio", "image"] as const;
export type LooseKind = (typeof LOOSE_KINDS)[number];

/** Lo de un tipo, o todo. Una página con audio sigue siendo una tarjeta: sale en los dos. */
export function filterLoose<T extends { id: string }>(
  pages: readonly T[],
  extras: LooseExtras,
  kind: LooseKind | null,
): { pages: T[]; boards: LooseBoard[] } {
  if (kind === null) return { pages: [...pages], boards: extras.boards };
  if (kind === "page") return { pages: [...pages], boards: [] };
  if (kind === "canvas" || kind === "tree")
    return { pages: [], boards: extras.boards.filter((board) => board.kind === kind) };
  const wanted = new Set(extras.media[kind]);
  return { pages: pages.filter((page) => wanted.has(page.id)), boards: [] };
}

/** Los tipos que hay de verdad, con cuántos: uno vacío no se ofrece. */
export function looseKinds<T extends { id: string }>(
  pages: readonly T[],
  extras: LooseExtras,
): { kind: LooseKind; count: number }[] {
  return LOOSE_KINDS.map((kind) => {
    const found = filterLoose(pages, extras, kind);
    return { kind, count: found.pages.length + found.boards.length };
  }).filter(({ count }) => count > 0);
}

/** Soltar una página en «Sin agrupar» la saca de su carpeta. null: ya estaba suelta. */
export function moveOut(roots: readonly MovableNode[], id: string): Move | null {
  if (roots.some((node) => node.id === id)) return null;
  return { parentId: null, position: generateKeyBetween(roots.at(-1)?.position ?? null, null) };
}
