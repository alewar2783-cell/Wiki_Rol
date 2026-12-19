"use client";

import { FileTextIcon } from "@/components/icons/file-text";
import { XIcon } from "@/components/icons/x";
import { useRef, useState } from "react";
import { es } from "@/i18n/es";
import { HIDDEN_LABEL } from "@/lib/blocks/rich-text";
import type { SelectOption } from "@/lib/infobox/schema";
import { optionIds, relatedPages } from "@/lib/infobox/values";
import { crumbsLabel, type PageOption } from "@/lib/links/mentions";
import { findPagesForRelation } from "@/server/actions/infobox";
import { PageIconInWorld } from "@/components/pages/page-icon-in-world";
import { hasPageIcon } from "@/lib/theme/page-icon";

const SEARCH_DELAY_MS = 150;

// Editores de los tipos que tienen varias partes: etiquetas y relación. Los usan la Infobox y
// la tabla de una colección. Cada cambio se avisa con onChange (quien lo usa lo guarda).

/** Etiquetas (multi-select): una lista de casillas que se abre al pulsar. */
export function MultiSelectEditor({
  label,
  options,
  value,
  onChange,
  onCreateOption,
  className = "",
  open = false,
}: {
  label: string;
  options: SelectOption[];
  value: Record<string, unknown> | null;
  onChange: (optionIds: string[]) => void;
  /** Crear una opción nueva y marcarla. */
  onCreateOption?: (label: string) => void;
  className?: string;
  /** Empieza abierto (al editar una celda de la tabla). */
  open?: boolean;
}) {
  const chosen = optionIds(value);
  const labels = options.filter((option) => chosen.includes(option.id)).map((o) => o.label);
  return (
    <details open={open || undefined} className={`group relative ${className}`}>
      <summary
        aria-label={label}
        className="border-wiki-border bg-wiki-bg rounded-wiki cursor-pointer list-none truncate border px-2 py-0.5 text-sm"
      >
        {labels.length ? (
          labels.join(", ")
        ) : (
          <span className="text-wiki-muted">{es.infobox.chooseOption}</span>
        )}
      </summary>
      <div className="border-wiki-border bg-wiki-panel rounded-wiki absolute z-20 mt-1 flex max-h-64 w-56 flex-col gap-0.5 overflow-y-auto border p-2 shadow-lg">
        {options.map((option) => (
          <label key={option.id} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={chosen.includes(option.id)}
              onChange={(event) =>
                onChange(
                  event.target.checked
                    ? [...chosen, option.id]
                    : chosen.filter((id) => id !== option.id),
                )
              }
              className="accent-wiki-accent"
            />
            {option.label}
          </label>
        ))}
        {onCreateOption && (
          <input
            placeholder={es.infobox.newOption}
            aria-label={es.infobox.newOption}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return;
              event.preventDefault();
              const text = event.currentTarget.value.trim();
              event.currentTarget.value = "";
              if (text) onCreateOption(text);
            }}
            className="border-wiki-border bg-wiki-bg rounded-wiki mt-1 border px-2 py-0.5 text-sm"
          />
        )}
      </div>
    </details>
  );
}

/** Relación: las páginas enlazadas como etiquetas (con ×) y un buscador para añadir más. */
export function RelationEditor({
  worldId,
  label,
  value,
  collectionId,
  multiple,
  onChange,
  autoFocus = false,
}: {
  worldId: string;
  label: string;
  value: Record<string, unknown> | null;
  collectionId: string | null;
  multiple: boolean;
  /** `picked`: la página recién elegida (para quien necesite su título). */
  onChange: (pageIds: string[], picked?: { id: string; title: string }) => void;
  autoFocus?: boolean;
}) {
  const pages = relatedPages(value);
  const ids = pages.flatMap((page) => ("id" in page ? [page.id] : []));
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PageOption[]>([]);
  const [open, setOpen] = useState(false);
  const latest = useRef(0);

  const search = (text: string) => {
    setQuery(text);
    setOpen(true);
    const ticket = ++latest.current;
    window.setTimeout(async () => {
      if (ticket !== latest.current) return;
      const found = await findPagesForRelation(worldId, text, collectionId).catch(() => []);
      if (ticket === latest.current) setResults(found.filter((page) => !ids.includes(page.id)));
    }, SEARCH_DELAY_MS);
  };
  const pick = (page: PageOption) => {
    onChange(multiple ? [...ids, page.id] : [page.id], { id: page.id, title: page.title });
    setQuery("");
    setResults([]);
    setOpen(false);
  };

  return (
    <div className="relative flex min-w-0 flex-col gap-1">
      {pages.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {pages.map((page, index) =>
            "id" in page ? (
              <span
                key={page.id}
                className="bg-wiki-canvas rounded-wiki flex items-center gap-1 px-1.5 text-xs"
              >
                {hasPageIcon(page.icon) && <PageIconInWorld icon={page.icon} />}
                {page.title}
                <button
                  type="button"
                  aria-label={es.infobox.removeRelated(page.title)}
                  onClick={() => onChange(ids.filter((id) => id !== page.id))}
                  className="text-wiki-muted hover:text-wiki-danger"
                >
                  <XIcon size={10} />
                </button>
              </span>
            ) : (
              <span key={`hidden-${index}`} className="text-wiki-muted text-xs">
                {HIDDEN_LABEL}
              </span>
            ),
          )}
        </div>
      )}
      {(multiple || pages.length === 0) && (
        <input
          autoFocus={autoFocus}
          value={query}
          placeholder={es.infobox.addRelated}
          aria-label={`${label}: ${es.infobox.addRelated}`}
          onChange={(event) => search(event.target.value)}
          onFocus={() => search(query)}
          onBlur={() => window.setTimeout(() => setOpen(false), 150)}
          onKeyDown={(event) => {
            if (event.key === "Escape") setOpen(false);
            if (event.key === "Enter" && results[0]) {
              event.preventDefault();
              pick(results[0]);
            }
          }}
          className="border-wiki-border bg-wiki-bg rounded-wiki w-full min-w-0 border px-2 py-0.5 text-sm"
        />
      )}
      {open && results.length > 0 && (
        <ul
          role="listbox"
          aria-label={label}
          className="border-wiki-border bg-wiki-panel rounded-wiki absolute top-full z-20 mt-1 w-64 max-w-[80vw] border p-1 shadow-lg"
        >
          {results.map((page) => (
            <li key={page.id}>
              <button
                type="button"
                role="option"
                aria-selected={false}
                onMouseDown={(event) => {
                  event.preventDefault();
                  pick(page);
                }}
                className="hover:bg-wiki-canvas rounded-wiki flex w-full items-start gap-2 px-2 py-1 text-left text-sm"
              >
                {hasPageIcon(page.icon) ? (
                  <PageIconInWorld icon={page.icon} />
                ) : (
                  <FileTextIcon size={14} className="mt-0.5" />
                )}
                <span className="min-w-0">
                  <span className="block truncate">{page.title}</span>
                  {page.crumbs.length > 0 && (
                    <span className="text-wiki-muted block truncate text-xs">
                      {crumbsLabel(page.crumbs)}
                    </span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
