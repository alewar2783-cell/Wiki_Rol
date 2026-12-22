"use client";

import { useMemo, useState } from "react";
import type { Calendar } from "@/engines/calendar";
import { es } from "@/i18n/es";
import { laneFills } from "@/lib/timeline/view";
import { type EventInitial, formAfterBulk, initialFrom } from "@/lib/timeline/form";
import { filterEvents, type ScopeFilter, scopeMarks } from "@/lib/timeline/partidas";
import type { Timeline, TimelineInfo } from "@/lib/timeline/types";
import type { AudienceGroups } from "@/lib/visibility";
import type { ExpansionOption } from "@/server/queries/expansions";
import { PredefinedEvents } from "../quests/predefined-events";
import { BulkVisibility } from "./bulk-visibility";
import { EventForm } from "./event-form";
import { canMark, MarkPanel, ScopeFilterSelect, validFilter } from "./scope-controls";
import { TimelineMenu } from "./timeline-menu";
import { TimelineSettings } from "./timeline-settings";
import { type AddKind, TimelineToolbar } from "./timeline-toolbar";
import { dotted } from "./timeline-canvas";
import {
  TimelineBody,
  TimelinePanels,
  toolBox,
  toolButton,
  useTimelineView,
  ZoomButtons,
} from "./timeline-view";
import { DateInput } from "@/components/calendar/date-input";
import { XIcon } from "@/components/icons/x";
import type { DateValue } from "@/lib/infobox/schema";

const text = es.timeline.screen;
const EVERYTHING: ScopeFilter = { kind: "all" };
// los formularios traen su propia caja: acá se la da la columna que flota
const floatingForm =
  "wiki-float bg-wiki-canvas overflow-hidden [&_section]:rounded-none [&_section]:border-0 [&_section]:bg-transparent";
const NO_DATE: DateValue = { day: null, precision: "year" };
/** Los eventos sin carril, en el filtro. */
const GENERAL = "general";
/** Lo que necesita la edición: solo llega al GM, y no cuando «ve como» otro. */
export type TimelineEditing = {
  calendars: Calendar[];
  groups: AudienceGroups;
  expansions: ExpansionOption[];
};

// La pantalla «Línea de tiempo»: un lienzo que ocupa todo el panel. Encima flotan el selector de línea (arriba a la
// izquierda), el zoom (abajo a la derecha), las herramientas (abajo al centro) y, a la derecha, lo que se abra.
export function TimelineScreen({
  worldSlug,
  worldName = "",
  timelines,
  calendar,
  data,
  editing,
  journalEntries,
}: {
  worldSlug: string;
  /** Para saber cuál es la línea Global en el menú. */
  worldName?: string | undefined;
  timelines: TimelineInfo[];
  calendar: Calendar;
  data: Timeline;
  editing?: TimelineEditing | undefined;
  /** Solo para el jugador que puede pedir información desde un «???». */
  journalEntries?: { id: string; title: string }[] | undefined;
}) {
  const { lanes, campaigns } = data;
  // el filtro es solo del GM; lo que se muestra sale de lo que la base ya dejó pasar
  const [chosenFilter, setFilter] = useState<ScopeFilter>(EVERYTHING);
  const isGm = editing !== undefined;
  const filter = useMemo(
    () => (isGm ? validFilter(chosenFilter, campaigns) : EVERYTHING),
    [isGm, chosenFilter, campaigns],
  );
  const [hiddenLanes, setHiddenLanes] = useState<ReadonlySet<string>>(new Set());
  const [eras, setEras] = useState(true);
  const loose = data.events.some((event) => !lanes.some((lane) => lane.id === event.laneId));
  const events = useMemo(
    () =>
      filterEvents(data.events, campaigns, filter).filter(
        ({ laneId }) =>
          !hiddenLanes.has(lanes.some((lane) => lane.id === laneId) ? laneId! : GENERAL),
      ),
    [data.events, campaigns, filter, lanes, hiddenLanes],
  );
  const marks = useMemo(() => scopeMarks(campaigns, filter), [campaigns, filter]);
  const markDays = useMemo(() => marks.map((mark) => mark.day), [marks]);
  const view = useTimelineView(calendar, events, markDays);
  const [form, setForm] = useState<EventInitial | null>(null);
  const [settings, setSettings] = useState(false);
  const [predefined, setPredefined] = useState(false);
  const [marking, setMarking] = useState<"start" | "today" | null>(null);
  const [marked, setMarked] = useState<ReadonlySet<string>>(new Set());

  const openForm = (initial: EventInitial) => {
    view.select(null);
    setForm(initial);
  };
  const toggle = (id: string) =>
    setMarked((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  // un evento borrado deja de estar marcado
  const markedIds = events.filter((event) => marked.has(event.id)).map((event) => event.id);

  // lo marcado que un filtro esconde no se cambia sin verlo
  const refilter = (apply: () => void) => {
    setMarked(new Set());
    view.select(null);
    apply();
  };
  const toggleLane = (id: string) =>
    refilter(() =>
      setHiddenLanes((current) => {
        const next = new Set(current);
        if (!next.delete(id)) next.add(id);
        return next;
      }),
    );

  const markable = canMark(campaigns);
  const add = (kind: AddKind) => {
    if (kind === "event") openForm({ timelineId: data.timeline.id });
    else if (kind === "predefined") setPredefined(true);
    else setMarking(kind);
  };

  return (
    // ocupa el panel entero, también su relleno: el que se desplaza es el lienzo
    <div className="absolute inset-0 overflow-hidden md:rounded-b-[var(--wiki-radius-panel)]">
      <h1 className="sr-only">{text.title}</h1>

      {events.length === 0 && marks.length === 0 ? (
        <div
          className="text-wiki-muted absolute inset-0 grid place-items-center p-8 text-center"
          style={{ background: `${dotted}, var(--wiki-bg)` }}
        >
          {text.noEvents}
        </div>
      ) : (
        <TimelineBody
          fill
          view={view}
          calendar={calendar}
          lanes={lanes}
          events={events}
          marks={marks}
          hideEras={!eras}
          hideLaneFilter
          marked={marked}
          onToggle={editing ? toggle : undefined}
          listHeader={
            editing &&
            markedIds.length > 0 && (
              <BulkVisibility
                worldSlug={worldSlug}
                ids={markedIds}
                groups={editing.groups}
                lineVisibility={data.timeline.visibility}
                onApplied={(ids) => setForm((open) => formAfterBulk(open, ids))}
                onClear={() => setMarked(new Set())}
              />
            )
          }
        />
      )}

      <div className="pointer-events-none absolute inset-x-3 top-2.5 z-30 flex items-start gap-2 *:pointer-events-auto">
        <TimelineMenu
          worldSlug={worldSlug}
          worldName={worldName}
          timelines={timelines}
          currentId={data.timeline.id}
          description={data.timeline.description}
        />
        {lanes.length > 0 && (
          <div
            role="group"
            aria-label={text.lanes}
            className="flex min-w-0 gap-1.5 overflow-x-auto [scrollbar-width:none]"
          >
            {[
              ...lanes.map((lane) => ({
                id: lane.id,
                name: lane.name,
                fill: laneFills[lane.color],
              })),
              ...(loose ? [{ id: GENERAL, name: text.general, fill: "var(--wiki-text)" }] : []),
            ].map((one) => (
              <button
                key={one.id}
                type="button"
                aria-pressed={!hiddenLanes.has(one.id)}
                onClick={() => toggleLane(one.id)}
                title={one.name}
                className="border-wiki-glass-line bg-wiki-glass-strong text-wiki-soft hover:border-wiki-accent flex min-h-11 max-w-44 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold aria-[pressed=false]:opacity-50 md:min-h-8"
              >
                <span
                  aria-hidden
                  className="size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: one.fill }}
                />
                <span className="truncate">{one.name}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {view.mode === "canvas" && (
        <div className={`${toolBox} absolute right-3 bottom-20 z-20 flex-col gap-0.5`}>
          <ZoomButtons view={view} />
        </div>
      )}

      <TimelineToolbar
        view={view}
        worldSlug={worldSlug}
        jump={
          <div className="p-1.5">
            <DateInput calendar={calendar} value={view.jump ?? NO_DATE} onChange={view.goTo} />
          </div>
        }
        filters={
          <div className="flex flex-col gap-1 p-1.5 text-sm">
            <label className="flex min-h-11 items-center gap-2 md:min-h-8">
              <input
                type="checkbox"
                checked={eras}
                onChange={(event) => setEras(event.target.checked)}
              />
              {text.showEras}
            </label>
            {editing && (
              <ScopeFilterSelect
                campaigns={campaigns}
                filter={filter}
                onFilter={(next) => refilter(() => setFilter(next))}
              />
            )}
          </div>
        }
        add={
          editing && {
            kinds: [
              "event",
              "predefined",
              ...(markable.start ? (["start"] as const) : []),
              ...(markable.today ? (["today"] as const) : []),
            ],
            onAdd: add,
          }
        }
        settings={editing && { open: settings, onToggle: () => setSettings(!settings) }}
      />

      {/* lo que se abre, en una columna a la derecha; en un celular, sobre la barra. Una cosa no cierra a la otra: lo que
          se está escribiendo no se pierde */}
      <div className="pointer-events-none absolute inset-x-2 bottom-20 z-40 flex max-h-[65%] flex-col gap-2 overflow-y-auto *:pointer-events-auto *:shrink-0 pane-md:inset-x-auto pane-md:top-2.5 pane-md:right-3 pane-md:max-h-none pane-md:w-80 rounded-[var(--wiki-radius-panel)]">
        <TimelinePanels
          floating
          view={view}
          calendar={calendar}
          lanes={lanes}
          events={events}
          worldSlug={worldSlug}
          journalEntries={journalEntries}
          onEdit={editing ? (event) => openForm(initialFrom(event, data.timeline.id)) : undefined}
          // todos los eventos, no solo los filtrados: así se sabe qué partidas ya tienen una copia
          partidas={editing ? { campaigns, events: data.events } : undefined}
        />

        {editing && form && (
          <div key={form.id ?? "new"} className={floatingForm}>
            <EventForm
              worldSlug={worldSlug}
              timelines={[data.timeline]}
              calendars={editing.calendars}
              lanes={{ [data.timeline.id]: lanes }}
              groups={editing.groups}
              expansions={editing.expansions}
              initial={form}
              campaigns={campaigns}
              onDone={() => setForm(null)}
            />
          </div>
        )}

        {editing && marking && (
          <div className={floatingForm}>
            <MarkPanel
              key={marking}
              kind={marking}
              worldSlug={worldSlug}
              calendar={calendar}
              campaigns={campaigns}
              onDone={() => setMarking(null)}
            />
          </div>
        )}

        {editing && predefined && (
          <div className={floatingForm}>
            <PredefinedEvents
              worldSlug={worldSlug}
              campaigns={campaigns}
              filter={filter}
              preferTimelineId={data.timeline.id}
              onClose={() => setPredefined(false)}
            />
          </div>
        )}

        {editing && settings && (
          <div className={floatingForm}>
            <div className="flex items-center justify-between gap-2 pt-2 pr-1.5 pl-3">
              <p className="font-bold">{es.timeline.edit.settings}</p>
              <button
                type="button"
                aria-label={text.closePanel}
                onClick={() => setSettings(false)}
                className={toolButton}
              >
                <XIcon size={16} />
              </button>
            </div>
            <TimelineSettings
              worldSlug={worldSlug}
              timelines={timelines}
              calendars={editing.calendars}
              groups={editing.groups}
              current={{ timeline: data.timeline, lanes }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
