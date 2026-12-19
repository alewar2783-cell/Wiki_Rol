"use client";

import { XIcon } from "@/components/icons/x";
import { useEffect, useState } from "react";
import { CatalogList, TakeForm } from "@/components/catalog/catalog-list";
import { es } from "@/i18n/es";
import type { CatalogItem } from "@/lib/sheets/inventory";

/** "Del catálogo" en la pestaña Inventario: la misma lista, para tomar a esta ficha. */
export function CatalogDialog({
  worldSlug,
  sheetId,
  items,
  options,
}: {
  worldSlug: string;
  sheetId: string;
  items: CatalogItem[];
  options: { types: string[]; rarities: string[] };
}) {
  const t = es.inventory.catalog;
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-wiki-link text-sm hover:underline"
      >
        {t.fromCatalog}
      </button>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.fromCatalog}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 md:px-2 md:pt-[10vh]"
          onClick={(event) => {
            if (event.target === event.currentTarget) setOpen(false);
          }}
        >
          <div className="border-wiki-border bg-wiki-canvas md:rounded-wiki flex h-full w-full max-w-3xl flex-col gap-3 overflow-y-auto border p-3 shadow-2xl md:h-auto md:max-h-[80vh]">
            <header className="flex items-center justify-between gap-2">
              <h2 className="font-display text-wiki-accent text-xl font-bold">{t.fromCatalog}</h2>
              <button
                type="button"
                aria-label={es.inventory.form.close}
                onClick={() => setOpen(false)}
                className="text-wiki-muted hover:text-wiki-text hover:bg-wiki-hover rounded-wiki p-1"
              >
                <XIcon size={18} aria-hidden />
              </button>
            </header>
            <CatalogList
              items={items}
              options={options}
              linked={false}
              toolbar={null}
              visibleToggle={null}
              action={(item) => (
                <TakeForm
                  worldSlug={worldSlug}
                  item={item}
                  target={sheetId}
                  sheets={[]}
                  onDone={() => setOpen(false)}
                />
              )}
            />
          </div>
        </div>
      )}
    </>
  );
}
