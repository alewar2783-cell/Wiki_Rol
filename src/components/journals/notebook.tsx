"use client";

import { searchBox, sheetCard } from "@/components/character-sheet/look";
import { SectionHeading, Segmented } from "@/components/character-sheet/fold-section";
import { BookOpenTextIcon } from "@/components/icons/book-open-text";
import { CaretRightIcon } from "@/components/icons/caret-right";
import { MagnifyingGlassIcon } from "@/components/icons/magnifying-glass";
import { NotePencilIcon } from "@/components/icons/note-pencil";
import { usePathname, useRouter } from "@/components/panels/panel-context";
import { settleAutosave } from "@/components/templates/settle";
import Link from "next/link";
import { type ReactNode, useEffect, useState, useSyncExternalStore } from "react";
import { es } from "@/i18n/es";
import { sortDays } from "@/lib/journal-days";
import { groupEntries, journalViews, type JournalView, pickView } from "@/lib/journal-groups";
import { DayActions, NewDayForm } from "./day-tools";
import { Fold, normalize, NotebookContext, type NotebookWriter } from "./notebook-context";

// El cuaderno (FP.5): todas las secciones en una sola página, plegables. Se puede ver por sección,
// por capítulo (cada uno con sus días) o por día de la historia, buscar y desplegar todo.

export type NotebookDay = {
  /** Id del bloque que es el día, o «section» si es la sección entera. */
  dayKey: string;
  title: string;
  number: number | null;
  searchText: string;
  body: ReactNode;
};

export type NotebookEntry = {
  id: string;
  title: string;
  /** Fecha y sesión. */
  meta: string;
  /** "Privada" / "Compartida con…" (solo para su autor y el GM). */
  badge?: ReactNode;
  /** Botones de la sección (compartir, abrir sola). */
  tools?: ReactNode;
  /** El texto plano de sus bloques, para buscar. */
  searchText: string;
  /** Sesión y etiquetas, para agrupar. */
  session: string | null;
  tags: string[];
  /** Su fecha real en español, y si es una nota rápida (esas se ordenan por fecha). */
  dateLabel: string;
  isNote: boolean;
  isChapter: boolean;
  /** La sección entera es un día. */
  isDay: boolean;
  days: NotebookDay[];
  /** Lo que no es un día (null si no hay nada). */
  rest: ReactNode | null;
  restText: string;
  /** El editor, o la sección para leer. */
  body: ReactNode;
  /** La sección para leer, también cuando tiene el editor. */
  readBody: ReactNode;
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

const writeClass =
  "text-wiki-link flex min-h-7 items-center gap-1 text-xs hover:underline pointer-coarse:min-h-11";

export function Notebook({
  entries,
  initialOpenId,
  initialDay = null,
  selected = null,
  writer = null,
}: {
  entries: NotebookEntry[];
  initialOpenId: string | null;
  /** «sección:día» a desplegar (?d=…). */
  initialDay?: string | null;
  /** La sección que se pidió escribir (?s=…). */
  selected?: string | null;
  writer?: NotebookWriter | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const editingId = writer?.editingId ?? null;
  const [daySection = "", dayKey = ""] = (initialDay ?? "").split(":");
  const [open, setOpen] = useState<Set<string>>(
    () =>
      new Set([
        ...(initialOpenId ? [`section:${initialOpenId}`] : []),
        ...(daySection
          ? [`section:${daySection}`, `chapter:${daySection}`, `day:${daySection}:${dayKey}`]
          : []),
      ]),
  );
  const [query, setQuery] = useState("");
  const [writing, setWriting] = useState(() =>
    selected && selected === editingId ? selected : null,
  );
  /** El día en el que ubicarse al abrir el editor. */
  const [target, setTarget] = useState(() =>
    selected && selected === daySection && dayKey !== "section" ? dayKey : "",
  );
  // Cada jugador recuerda cómo lleva su diario (en este dispositivo)
  const stored = useSyncExternalStore(
    subscribeView,
    () => window.localStorage.getItem(VIEW_KEY),
    () => null,
  );
  const view = pickView(
    stored,
    entries.some((entry) => entry.isChapter),
  );
  const story = view === "chapter" || view === "day";

  /** Al volver del editor a las listas, que muestren lo que se acaba de escribir. */
  const reread = async () => {
    if (!editingId) return;
    await settleAutosave();
    router.refresh();
  };
  const changeView = (next: JournalView) => {
    window.localStorage.setItem(VIEW_KEY, next);
    setTarget("");
    window.dispatchEvent(new Event(VIEW_EVENT));
    setWriting(null);
    void reread();
  };
  const write = (sectionId: string, blockId: string | null) => {
    if (sectionId === editingId) {
      setOpen((current) => new Set([...current, `section:${sectionId}`]));
      setTarget(blockId ?? "");
      setWriting(sectionId);
      return;
    }
    router.push(`${pathname}?s=${sectionId}&d=${sectionId}:${blockId ?? ""}#s-${sectionId}`);
  };

  // Lleva a la sección abierta (o a la del enlace #s-…), como un cuaderno abierto por la página
  useEffect(() => {
    const hash = window.location.hash.startsWith("#s-")
      ? window.location.hash.slice(1)
      : initialOpenId && entries.length > 3
        ? `s-${initialOpenId}`
        : null;
    if (hash) document.getElementById(hash)?.scrollIntoView({ block: "start" });
  }, [initialOpenId, entries.length]);

  // El editor, ubicado en el día: a la vista y con el cursor al final de él
  useEffect(() => {
    if (!editingId || !target) return;
    const frame = requestAnimationFrame(() => {
      const day = document.querySelector(`#s-${editingId} #b-${target}`);
      day?.scrollIntoView({ block: "start" });
      const fields = day?.querySelectorAll<HTMLElement>("[contenteditable=true]");
      fields?.[fields.length - 1]?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [editingId, target, writing, view]);

  const needle = normalize(query.trim());
  const matches = (text: string) => !needle || normalize(text).includes(needle);
  const shown = entries.filter((entry) => matches(`${entry.title} ${entry.searchText}`));
  const toggle = (key: string) =>
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const expandAll = () =>
    setOpen(
      new Set(
        entries.flatMap((entry) => [
          `section:${entry.id}`,
          `chapter:${entry.id}`,
          `rest:${entry.id}`,
          ...entry.days.map((day) => `day:${entry.id}:${day.dayKey}`),
        ]),
      ),
    );

  const card = (entry: NotebookEntry, alone: boolean) => {
    // Al buscar, lo que coincide se despliega; lo demás se esconde
    const visible = alone || shown.includes(entry);
    const isOpen = alone || (needle ? visible : open.has(`section:${entry.id}`));
    const editing = entry.id === editingId;
    return (
      <section
        key={entry.id}
        id={`s-${entry.id}`}
        hidden={alone ? writing !== entry.id : !visible}
        className={`${sheetCard} mb-2 scroll-mt-20 px-3.5 ${isOpen ? "py-3" : "py-2"}`}
      >
        {/* El título pliega la tarjeta; la fecha y las marcas van debajo si no entran al lado */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
          <h3 className="max-w-full min-w-0 flex-[1_1_auto]">
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => toggle(`section:${entry.id}`)}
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
        {/* El editor sigue montado aunque esté plegado: no pierde lo que se está guardando.
            Lo demás no se dibuja hasta abrirlo */}
        {(editing || isOpen) && (
          <div hidden={!isOpen} className="flex flex-col gap-3 pt-2.5 pane-md:pl-6">
            <div className="flex flex-wrap items-center gap-3">
              {writer &&
                (editing ? (
                  <span className="text-wiki-accent flex items-center gap-1 text-xs">
                    <NotePencilIcon size={12} aria-hidden /> {es.journals.writingHere}
                  </span>
                ) : (
                  <Link
                    // Con la ruta del router: la barra puede mostrar la dirección linda
                    href={`${pathname}?s=${entry.id}#s-${entry.id}`}
                    scroll={false}
                    className={writeClass}
                  >
                    <NotePencilIcon size={12} aria-hidden /> {es.journals.writeHere}
                  </Link>
                ))}
              {entry.tools}
            </div>
            {/* Una sección que es un día también se puede llevar a un capítulo */}
            {writer && entry.isDay && !alone && (
              <DayActions sectionId={entry.id} dayKey="section" />
            )}
            {entry.body}
          </div>
        )}
      </section>
    );
  };

  const groupTitle = (key: string, label: string) => (
    <h3 key={key} className="t-label pt-2 pb-1.5 first:pt-0">
      {label}
    </h3>
  );

  const cards = () => {
    if (story) {
      const editing = entries.find((entry) => entry.id === editingId);
      return editing ? [card(editing, true)] : [];
    }
    return groupEntries(entries, view).flatMap((group) => [
      ...(view === "none"
        ? []
        : [
            groupTitle(
              `h-${group.key}`,
              group.label === null
                ? view === "session"
                  ? es.journals.noSession
                  : es.journals.noTag
                : view === "tag"
                  ? `#${group.label}`
                  : group.label,
            ),
          ]),
      ...group.entries.map((entry) => card(entry, false)),
    ]);
  };

  const dayFold = (entry: NotebookEntry, day: NotebookDay, mark: string | null) => (
    <Fold
      key={`${entry.id}:${day.dayKey}`}
      foldKey={`day:${entry.id}:${day.dayKey}`}
      title={day.title}
      searchText={day.searchText}
      meta={mark}
      className={`${sheetCard} mb-1.5 px-3 py-1`}
      actions={writer ? <DayActions sectionId={entry.id} dayKey={day.dayKey} /> : undefined}
    >
      {day.body}
    </Fold>
  );

  const sectionFold = (entry: NotebookEntry, key: string, body: ReactNode, text: string) => (
    <Fold
      key={key}
      foldKey={key}
      title={entry.title}
      searchText={text}
      meta={
        <span className="flex flex-wrap items-center gap-x-3">
          <span>{entry.meta}</span>
          {entry.badge}
        </span>
      }
      className={`${sheetCard} mb-1.5 px-3 py-1`}
      actions={
        <>
          {writer && (
            <button type="button" onClick={() => write(entry.id, null)} className={writeClass}>
              <NotePencilIcon size={12} aria-hidden /> {es.journals.writeHere}
            </button>
          )}
          {entry.tools}
        </>
      }
    >
      {body}
    </Fold>
  );

  const byChapter = () => {
    const chapters = entries.filter((entry) => entry.isChapter);
    const outside = shown.filter((entry) => !entry.isChapter);
    return (
      <div className="flex flex-col">
        {chapters.length === 0 && (
          <p className="text-wiki-muted pb-2 text-sm">{es.journals.noChapters}</p>
        )}
        {chapters
          .filter((entry) => shown.includes(entry))
          .map((entry) => {
            // Si coincide el nombre del capítulo, se ven todos sus días
            const days = sortDays(entry.days).filter(
              (day) => matches(entry.title) || matches(`${day.title} ${day.searchText}`),
            );
            return (
              <Fold
                key={entry.id}
                anchorId={`c-${entry.id}`}
                foldKey={`chapter:${entry.id}`}
                title={entry.title}
                forceOpen={needle !== ""}
                meta={
                  <span className="flex flex-wrap items-center gap-x-3">
                    <span>{es.journals.dayCount(entry.days.length)}</span>
                    {entry.badge}
                  </span>
                }
                className={`${sheetCard} mb-2 px-3 py-1.5`}
                actions={
                  <>
                    {writer && (
                      <button
                        type="button"
                        onClick={() => write(entry.id, null)}
                        className={writeClass}
                      >
                        <NotePencilIcon size={12} aria-hidden /> {es.journals.writeHere}
                      </button>
                    )}
                    {entry.tools}
                  </>
                }
              >
                {!needle && entry.rest}
                <div className="flex flex-col">{days.map((day) => dayFold(entry, day, null))}</div>
                {writer && <NewDayForm chapterId={entry.id} />}
              </Fold>
            );
          })}
        {outside.length > 0 && (
          <>
            {groupTitle("outside", es.journals.outsideChapters)}
            {outside.map((entry) =>
              entry.isDay
                ? entry.days.map((day) => dayFold(entry, day, null))
                : sectionFold(entry, `section:${entry.id}`, entry.readBody, entry.searchText),
            )}
          </>
        )}
      </div>
    );
  };

  const byDay = () => {
    const days = sortDays(
      entries.flatMap((entry) => entry.days.map((day) => ({ entry, day, number: day.number }))),
    );
    const hasDays = days.length > 0;
    // Las notas rápidas (y todo, si no hay días de historia) van por su fecha
    const dated = entries.filter((entry) => !hasDays || (entry.isNote && entry.days.length === 0));
    const loose = entries.filter(
      (entry) =>
        !dated.includes(entry) &&
        !entry.isDay &&
        (entry.days.length === 0 ? !entry.isChapter || entry.rest !== null : entry.rest !== null),
    );
    const looseShown = loose.filter((entry) =>
      matches(`${entry.title} ${entry.days.length ? entry.restText : entry.searchText}`),
    );
    const dates = [...new Set(dated.filter((e) => shown.includes(e)).map((e) => e.dateLabel))];
    return (
      <div className="flex flex-col">
        {days
          .filter(({ day }) => matches(`${day.title} ${day.searchText}`))
          .map(({ entry, day }) => dayFold(entry, day, entry.isChapter ? entry.title : null))}
        {dates.flatMap((date) => [
          groupTitle(`h-${date}`, date),
          ...dated
            .filter((entry) => entry.dateLabel === date && shown.includes(entry))
            .map((entry) =>
              sectionFold(entry, `section:${entry.id}`, entry.readBody, entry.searchText),
            ),
        ])}
        {looseShown.length > 0 && (
          <>
            {groupTitle("noDay", es.journals.noDay)}
            {looseShown.map((entry) =>
              entry.days.length
                ? sectionFold(entry, `rest:${entry.id}`, entry.rest, entry.restText)
                : sectionFold(entry, `section:${entry.id}`, entry.readBody, entry.searchText),
            )}
          </>
        )}
      </div>
    );
  };

  return (
    <NotebookContext.Provider
      value={{ needle, isOpen: (key) => open.has(key), toggle, writer, write }}
    >
      <div className="flex flex-col gap-3">
        <SectionHeading icon={<BookOpenTextIcon size={20} aria-hidden />} count={entries.length}>
          {es.journals.entries}
        </SectionHeading>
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
          <button type="button" onClick={expandAll} className="btn btn-sm btn-quiet">
            {es.journals.expandAll}
          </button>
          <button type="button" onClick={() => setOpen(new Set())} className="btn btn-sm btn-quiet">
            {es.journals.collapseAll}
          </button>
        </div>
        {story && writing && (
          <button
            type="button"
            onClick={() => {
              setTarget("");
              setWriting(null);
              void reread();
            }}
            className={`${writeClass} self-start`}
          >
            ← {es.journals.backToDays}
          </button>
        )}
        {needle && shown.length === 0 && (
          <p className="text-wiki-muted text-sm">{es.journals.noMatches}</p>
        )}
        {/* Todas las tarjetas son hermanas: cambiar de vista no vuelve a montar el editor */}
        <div className="flex flex-col">{cards()}</div>
        {story && !writing && (view === "chapter" ? byChapter() : byDay())}
      </div>
    </NotebookContext.Provider>
  );
}
