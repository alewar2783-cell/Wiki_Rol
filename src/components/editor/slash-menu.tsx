"use client";

import { es } from "@/i18n/es";
import type { CatalogItem } from "@/lib/blocks/catalog";

// El menú que aparece al escribir "/" en un bloque vacío (ED-04). Se maneja con el teclado
// desde el propio bloque (flechas, Enter, Escape) o con el ratón.
export function SlashMenu({
  items,
  selected,
  onPick,
}: {
  items: CatalogItem[];
  selected: number;
  onPick: (item: CatalogItem) => void;
}) {
  return (
    <div
      role="listbox"
      aria-label={es.blocks.slashTitle}
      className="border-wiki-border bg-wiki-panel rounded-wiki absolute top-full left-0 z-20 mt-1 w-64 border p-1 shadow-lg"
    >
      <p className="text-wiki-muted px-2 py-1 text-xs tracking-wide uppercase">
        {es.blocks.slashTitle}
      </p>
      {items.length === 0 ? (
        <p className="text-wiki-muted px-2 py-1 text-sm">{es.blocks.slashEmpty}</p>
      ) : (
        items.map((item, index) => (
          <button
            key={item.type}
            type="button"
            role="option"
            aria-selected={index === selected}
            // mousedown: elige antes de que el bloque pierda el foco
            onMouseDown={(event) => {
              event.preventDefault();
              onPick(item);
            }}
            className={`rounded-wiki block w-full px-2 py-1 text-left text-sm ${
              index === selected ? "bg-wiki-canvas text-wiki-accent" : "hover:bg-wiki-canvas"
            }`}
          >
            {item.label}
          </button>
        ))
      )}
    </div>
  );
}
