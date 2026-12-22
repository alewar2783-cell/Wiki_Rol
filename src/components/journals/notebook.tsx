"use client";

import { searchBox, sheetCard } from "@/components/character-sheet/look";
import { SectionHeading, Segmented } from "@/components/character-sheet/fold-section";
import { BookOpenTextIcon } from "@/components/icons/book-open-text";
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
      <SectionHeading icon={<BookOpenTextIcon size={20} aria-hidden />} count={entries.length}>
        {es.journals.entries}
      </SectionHeading>
      {entries.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <label className={`${searchBox} w-full pane-sm:w-auto pane-sm:max-w-60 pane-sm:flex-1`}>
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
          <Segmented
            label={es.journals.viewBy}
            value={view}
            options={journalViews.map((one) => ({ value: one, label: es.journals.views[one] }))}
            onChange={changeView}
          />
          <button
            type="button"
            onClick={() => setOpen(new Set(entries.map((entry) => entry.id)))}
            className="btn btn-sm btn-quiet"
          >
            {es.journals.expandAll}
          </button>
          <button type="button" onClick={() => setOpen(new Set())} className="btn btn-sm btn-quiet">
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
              <h3 className="t-label pb-1.5">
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
                  className={`${sheetCard} mb-2 scroll-mt-20 px-3.5 ${isOpen ? "py-3" : "py-2"}`}
                >
                  {/* El título pliega la tarjeta; la fecha y las marcas van debajo si no entran al lado */}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                    <h3 className="max-w-full min-w-0 flex-[1_1_auto]">
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => toggle(entry.id)}
                        className="hover:text-wiki-link flex min-h-7 w-full items-center gap-2 text-left text-[15px] font-bold pointer-coarse:min-h-11"
                      >
                        <CaretRightIcon
                          size={16}
                          aria-hidden
                          className={`text-wiki-muted shrink-0 transition-transform motion-reduce:transition-none ${isOpen ? "rotate-90" : ""}`}
                        />
                        <span className="min-w-0 break-words">{entry.title}</span>
                      </button>
                    </h3>
                    <span className="text-wiki-muted flex flex-wrap items-center gap-x-3 gap-y-1 pl-6 text-xs">
                      <span>{entry.meta}</span>
                      {entry.badge}
                    </span>
                  </div>
                  {/* Plegada sigue montada (y oculta): el editor no pierde lo que se está guardando */}
                  <div hidden={!isOpen} className="flex flex-col gap-3 pt-2.5 pane-md:pl-6">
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
