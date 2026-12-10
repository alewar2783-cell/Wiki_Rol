"use client";

import { useEffect, useRef, useState } from "react";
import { es } from "@/i18n/es";
import { searchWorld } from "@/server/actions/search";

const SEARCH_DELAY_MS = 250;

export type PickedPage = { id: string; title: string };

/** Quita de los resultados la página excluida (p. ej. la propia al conectar). */
export function withoutPage(pages: PickedPage[], excludeId?: string): PickedPage[] {
  return excludeId ? pages.filter((page) => page.id !== excludeId) : pages;
}

/**
 * Busca páginas del mundo por título y deja elegir una (la búsqueda ya viene filtrada por la base:
 * es la del buscador global). Solo cuenta cada página una vez aunque coincida en varios bloques.
 */
export function PageSearch({
  worldSlug,
  onPick,
  disabled = false,
  excludeId,
}: {
  worldSlug: string;
  onPick: (page: PickedPage) => void;
  disabled?: boolean;
  /** Página que no se ofrece entre los resultados. */
  excludeId?: string;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PickedPage[]>([]);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState("");
  const latest = useRef(0);

  useEffect(() => {
    const text = query.trim();
    const ticket = ++latest.current;
    if (!text) return;
    const timer = window.setTimeout(async () => {
      setSearching(true);
      const found = await searchWorld(worldSlug, text).catch(() => []);
      if (ticket !== latest.current) return; // llegó tarde: hay una búsqueda más nueva
      const pages = new Map<string, PickedPage>();
      for (const row of found) {
        if (!pages.has(row.pageId)) pages.set(row.pageId, { id: row.pageId, title: row.title });
      }
      setResults(withoutPage([...pages.values()], excludeId));
      setSearched(text);
      setSearching(false);
    }, SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [query, worldSlug, excludeId]);

  const text = query.trim();
  const showResults = text !== "" && searched === text;
  return (
    <div className="flex flex-col gap-1">
      <input
        type="search"
        value={query}
        disabled={disabled}
        onChange={(event) => setQuery(event.target.value)}
        aria-label={es.maps.editor.pageSearch.label}
        placeholder={es.maps.editor.pageSearch.placeholder}
        className="border-wiki-border bg-wiki-bg rounded-wiki placeholder:text-wiki-muted border px-2 py-1 text-sm disabled:opacity-60"
      />
      {text !== "" && searching && (
        <p role="status" className="text-wiki-muted text-xs">
          {es.maps.editor.pageSearch.searching}
        </p>
      )}
      {showResults && !searching && results.length === 0 && (
        <p role="status" className="text-wiki-muted text-xs">
          {es.maps.editor.pageSearch.empty}
        </p>
      )}
      {showResults && results.length > 0 && (
        <ul
          aria-label={es.maps.editor.pageSearch.results}
          className="border-wiki-border rounded-wiki max-h-40 overflow-y-auto border"
        >
          {results.map((page) => (
            <li key={page.id}>
              <button
                type="button"
                disabled={disabled}
                onClick={() => {
                  onPick(page);
                  setQuery("");
                  setResults([]);
                  setSearched("");
                }}
                className="hover:bg-wiki-canvas w-full truncate px-2 py-1 text-left text-sm"
              >
                {page.title}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
