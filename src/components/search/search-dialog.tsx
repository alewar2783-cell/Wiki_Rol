"use client";

import { FileTextIcon } from "@/components/icons/file-text";
import { MagnifyingGlassIcon } from "@/components/icons/magnifying-glass";
import { XIcon } from "@/components/icons/x";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { es } from "@/i18n/es";
import { resultPath, type SearchResult, snippetParts } from "@/lib/search/results";
import { searchWorld } from "@/server/actions/search";
import { pageHref } from "@/lib/page-path";
import { PageIconView } from "@/components/pages/page-icon-view";
import { hasPageIcon } from "@/lib/theme/page-icon";

const SEARCH_DELAY_MS = 150; // espera a que se deje de escribir un momento

// Buscador global (NAV-05): el cuadro de la barra superior y Ctrl+K (⌘K en Mac) abren una
// ventana; los resultados llegan ya filtrados por la base. Se maneja con ↑/↓, Enter y Escape.
export function SearchDialog({ worldSlug, worldName }: { worldSlug: string; worldName: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searched, setSearched] = useState("");
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const latest = useRef(0);

  // Ctrl+K / ⌘K abre (o cierra) el buscador desde cualquier sitio
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((current) => !current);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (open) inputRef.current?.select();
  }, [open]);

  const search = (text: string) => {
    setQuery(text);
    const ticket = ++latest.current;
    if (!text.trim()) {
      setResults([]);
      setSearched("");
      setLoading(false);
      return;
    }
    setLoading(true);
    window.setTimeout(async () => {
      if (ticket !== latest.current) return; // ya se escribió otra cosa
      const found = await searchWorld(worldSlug, text).catch(() => []);
      if (ticket !== latest.current) return; // llegó tarde: hay una búsqueda más nueva
      setResults(found);
      setSearched(text);
      setSelected(0);
      setLoading(false);
    }, SEARCH_DELAY_MS);
  };

  const go = (result: SearchResult) => {
    setOpen(false);
    router.push(pageHref(worldSlug, result.pageId, result.title));
  };

  const kindLabel = (kind: SearchResult["kind"]) =>
    kind === "page"
      ? es.search.kindPage
      : kind === "property"
        ? es.search.kindProperty
        : es.search.kindBlock;

  return (
    <>
      {/* En el ordenador, un cuadro con el atajo; en el móvil, solo la lupa */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="border-wiki-border bg-wiki-bg text-wiki-muted hover:text-wiki-text rounded-wiki ml-auto hidden w-72 items-center gap-2 border px-3 py-1.5 text-left text-sm md:flex"
      >
        <MagnifyingGlassIcon size={16} />
        <span className="flex-1">{es.shell.searchPlaceholder}</span>
        <kbd className="font-mono text-xs">{es.shell.searchShortcut}</kbd>
      </button>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={es.shell.searchPlaceholder}
        className="text-wiki-muted rounded-wiki ml-auto p-2 md:hidden"
      >
        <MagnifyingGlassIcon size={20} />
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 px-2 pt-[10vh]"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={es.search.title}
            className="border-wiki-border bg-wiki-panel rounded-wiki flex max-h-[75vh] w-full max-w-2xl flex-col overflow-hidden border shadow-2xl"
          >
            <div className="border-wiki-border flex items-center gap-2 border-b px-3">
              <MagnifyingGlassIcon size={18} className="text-wiki-muted shrink-0" />
              <input
                ref={inputRef}
                autoFocus
                value={query}
                onChange={(event) => search(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") setOpen(false);
                  else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                    event.preventDefault();
                    const count = Math.max(results.length, 1);
                    setSelected(
                      (current) => (current + (event.key === "ArrowUp" ? -1 : 1) + count) % count,
                    );
                  } else if (event.key === "Enter") {
                    const result = results[selected];
                    if (result) go(result);
                  }
                }}
                placeholder={es.shell.searchPlaceholder}
                aria-label={es.search.title}
                role="combobox"
                aria-expanded={results.length > 0}
                aria-controls="search-results"
                className="min-w-0 flex-1 bg-transparent py-3 text-base outline-none"
              />
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={es.search.close}
                className="text-wiki-muted hover:text-wiki-text p-1"
              >
                <XIcon size={18} />
              </button>
            </div>

            <div className="overflow-y-auto p-1">
              {!query.trim() && <p className="text-wiki-muted p-3 text-sm">{es.search.hint}</p>}
              {query.trim() && results.length === 0 && (
                <p className="text-wiki-muted p-3 text-sm">
                  {loading || searched !== query ? es.search.searching : es.search.empty}
                </p>
              )}
              {results.length > 0 && (
                <ul id="search-results" role="listbox" aria-label={es.search.results}>
                  {results.map((result, index) => (
                    <li
                      key={`${result.kind}-${result.pageId}-${result.blockId ?? index}`}
                      role="option"
                      aria-selected={index === selected}
                    >
                      <button
                        type="button"
                        onMouseEnter={() => setSelected(index)}
                        onClick={() => go(result)}
                        className={`rounded-wiki flex w-full flex-col gap-0.5 px-3 py-2 text-left ${
                          index === selected ? "bg-wiki-canvas" : ""
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          {hasPageIcon(result.icon) ? (
                            <PageIconView icon={result.icon} worldSlug={worldSlug} />
                          ) : (
                            <FileTextIcon size={14} className="text-wiki-muted shrink-0" />
                          )}
                          <span className="text-wiki-accent min-w-0 flex-1 truncate font-bold">
                            {result.title}
                          </span>
                          <span className="text-wiki-muted shrink-0 text-xs">
                            {kindLabel(result.kind)}
                          </span>
                        </span>
                        <span className="text-wiki-muted truncate text-xs">
                          {resultPath(worldName, result.crumbs, result.title)}
                        </span>
                        {result.snippet && (
                          <span className="line-clamp-2 text-sm">
                            {result.kind === "page" && `${es.search.alias} `}
                            {snippetParts(result.snippet).map((part, partIndex) =>
                              part.hit ? (
                                <mark
                                  key={partIndex}
                                  className="text-wiki-text rounded-sm bg-[color-mix(in_srgb,var(--wiki-accent)_35%,transparent)] px-0.5"
                                >
                                  {part.text}
                                </mark>
                              ) : (
                                <span key={partIndex}>{part.text}</span>
                              ),
                            )}
                          </span>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
