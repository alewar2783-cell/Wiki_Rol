"use client";

import { CaretRightIcon } from "@/components/icons/caret-right";
import { MagnifyingGlassIcon } from "@/components/icons/magnifying-glass";
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { es } from "@/i18n/es";
import { groupEntries, type JournalView, journalViews } from "@/lib/journal-groups";

// El cuaderno (FP.5): todas las secciones en una sola página, plegables. Abre con una sección
// desplegada (la última escrita, o la elegida) y se puede buscar o desplegar todo para leerlo.

export type NotebookEntry = {
  id: string;
  title: string;
  /** Fecha y sesión. */
  meta: string;
  /** "Privada" / "Compartida con…" (solo para su autor y el GM). */
  badge?: ReactNode;
  /** Botones de la sección (escribir aquí, compartir, abrir sola). */
  tools?: ReactNode;
  /** El texto plano de sus bloques, para buscar. */
  searchText: string;
  /** Día (año-mes-día), sesión y etiquetas, para agrupar. */
  day: string;
  session: string | null;
  tags: string[];
  body: ReactNode;
};

const VIEW_KEY = "wiki-journal-view";
const VIEW_EVENT = "wiki-journal-view-changed";
function subscribeView(onChange: () => void) {
  window.addEventListener(VIEW_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(VIEW_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** Sin tildes ni mayúsculas, como la búsqueda de la wiki. */
function normalize(text: string) {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export function Notebook({
  entries,
  initialOpenId,
}: {
  entries: NotebookEntry[];
  initialOpenId: string | null;
}) {
  const [open, setOpen] = useState<Set<string>>(
    () => new Set(initialOpenId ? [initialOpenId] : []),
  );
  const [query, setQuery] = useState("");
  // Cada jugador recuerda cómo lleva su diario (en este dispositivo)
  const stored = useSyncExternalStore(
    subscribeView,
    () => window.localStorage.getItem(VIEW_KEY),
    () => null,
  );
  const view: JournalView = journalViews.includes(stored as JournalView)
    ? (stored as JournalView)
    : "none";
  const changeView = (next: JournalView) => {
    window.localStorage.setItem(VIEW_KEY, next);
    window.dispatchEvent(new Event(VIEW_EVENT));
  };

  // Lleva a la sección abierta (o a la del enlace #s-…), como un cuaderno abierto por la página
  useEffect(() => {
    const target = window.location.hash.startsWith("#s-")
      ? window.location.hash.slice(1)
      : initialOpenId && entries.length > 3
        ? `s-${initialOpenId}`
        : null;
    if (target) document.getElementById(target)?.scrollIntoView({ block: "start" });
  }, [initialOpenId, entries.length]);

  const needle = normalize(query.trim());
  const shown = needle
    ? entries.filter((entry) => normalize(`${entry.title} ${entry.searchText}`).includes(needle))
    : entries;
  const toggle = (id: string) =>
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div className="flex flex-col gap-3">
      {entries.length > 1 && (
        <div className="flex flex-wrap items-center gap-3">
          <label className="border-wiki-border bg-wiki-bg rounded-wiki flex min-w-48 flex-1 items-center gap-2 border px-2 py-1">
            <MagnifyingGlassIcon size={14} className="text-wiki-muted shrink-0" aria-hidden />
            <span className="sr-only">{es.journals.search}</span>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={es.journals.searchPlaceholder}
              className="min-w-0 flex-1 bg-transparent text-sm outline-none"
            />
          </label>
          <select
            aria-label={es.journals.viewBy}
            value={view}
            onChange={(event) => changeView(event.target.value as JournalView)}
            className="border-wiki-border bg-wiki-bg rounded-wiki border px-2 py-1 text-sm"
          >
            {journalViews.map((one) => (
              <option key={one} value={one}>
                {es.journals.views[one]}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setOpen(new Set(entries.map((entry) => entry.id)))}
            className="text-wiki-link text-sm hover:underline"
          >
            {es.journals.expandAll}
          </button>
          <button
            type="button"
            onClick={() => setOpen(new Set())}
            className="text-wiki-link text-sm hover:underline"
          >
            {es.journals.collapseAll}
          </button>
        </div>
      )}
      {needle && shown.length === 0 && (
        <p className="text-wiki-muted text-sm">{es.journals.noMatches}</p>
      )}
      <div className="flex flex-col gap-4">
        {groupEntries(entries, view).map((group) => (
          <div key={group.key} className="flex flex-col">
            {group.label !== null || view !== "none" ? (
              <h3 className="text-wiki-muted pb-1 text-xs font-semibold tracking-wide uppercase">
                {group.label === null
                  ? view === "session"
                    ? es.journals.noSession
                    : es.journals.noTag
                  : view === "tag"
                    ? `#${group.label}`
                    : group.label}
              </h3>
            ) : null}
            {group.entries.map((entry) => {
              // Al buscar, lo que coincide se despliega; lo demás se esconde
              const visible = !needle || shown.includes(entry);
              const isOpen = needle ? visible : open.has(entry.id);
              return (
                <section
                  key={entry.id}
                  id={`s-${entry.id}`}
                  hidden={!visible}
                  className="bg-wiki-canvas mb-2 scroll-mt-20 rounded-[var(--wiki-radius-panel)] px-3.5 py-2.5"
                >
                  {/* La cabecera entera pliega la tarjeta; la fecha y las marcas van en la misma línea */}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <h2 className="min-w-0 flex-1">
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => toggle(entry.id)}
                        className="font-display hover:text-wiki-accent flex w-full items-center gap-2 text-left text-[17px] font-bold"
                      >
                        <CaretRightIcon
                          size={16}
                          aria-hidden
                          className={`text-wiki-muted shrink-0 transition-transform ${isOpen ? "rotate-90" : ""}`}
                        />
                        <span className="min-w-0 truncate">{entry.title}</span>
                      </button>
                    </h2>
                    <span className="text-wiki-muted flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                      <span>{entry.meta}</span>
                      {entry.badge}
                    </span>
                  </div>
                  {/* Plegada sigue montada (y oculta): el editor no pierde lo que se está guardando */}
                  <div hidden={!isOpen} className="flex flex-col gap-3 pt-3 pane-md:pl-7">
                    {entry.tools && (
                      <div className="flex flex-wrap items-center gap-3">{entry.tools}</div>
                    )}
                    {entry.body}
                  </div>
                </section>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
