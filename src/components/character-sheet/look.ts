// Las superficies de la ficha (DESIGN §2.5): una tarjeta de vidrio y, adentro, casilleros más oscuros.
// Sin sombra: la única sombra es la de lo que flota.

/** Una tarjeta de la ficha. */
export const sheetCard =
  "border-wiki-glass-line bg-wiki-glass rounded-[var(--wiki-radius-panel)] border";

/** Un casillero dentro de una tarjeta (un número, una moneda). */
export const sheetTile = "border-wiki-glass-line bg-wiki-bg/30 min-w-0 rounded-xl border";

/** Los filtros en pastilla (Todas, Activas…). */
export const filterChip =
  "border-wiki-glass-line bg-wiki-control text-wiki-muted hover:text-wiki-text aria-pressed:bg-wiki-selected aria-pressed:text-wiki-text aria-pressed:border-wiki-glass-line-strong inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs font-bold whitespace-nowrap pointer-coarse:h-11 pointer-coarse:px-3.5";

/** El buscador de una pestaña. */
export const searchBox =
  "border-wiki-glass-line bg-wiki-bg/45 text-wiki-muted focus-within:border-wiki-focus rounded-wiki flex h-8 min-w-[140px] items-center gap-1.5 border px-2.5 pointer-coarse:h-11";
