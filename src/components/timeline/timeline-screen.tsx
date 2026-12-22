"use client";

import { useRouter } from "@/components/panels/panel-context";
import { useMemo, useState } from "react";
import type { Calendar } from "@/engines/calendar";
import { es } from "@/i18n/es";
import { type EventInitial, formAfterBulk, initialFrom } from "@/lib/timeline/form";
import { filterEvents, type ScopeFilter, scopeMarks } from "@/lib/timeline/partidas";
import type { Timeline, TimelineInfo } from "@/lib/timeline/types";
import type { AudienceGroups } from "@/lib/visibility";
import type { ExpansionOption } from "@/server/queries/expansions";
import { PredefinedEvents } from "../quests/predefined-events";
import { BulkVisibility } from "./bulk-visibility";
import { EventForm } from "./event-form";
import { ScopeControls, validFilter } from "./scope-controls";
import { TimelineSettings } from "./timeline-settings";
import {
  TimelineBody,
  timelineButton as button,
  TimelineControls,
  TimelineJump,
  TimelinePanels,
  useTimelineView,
} from "./timeline-view";

const text = es.timeline.screen;
const EVERYTHING: ScopeFilter = { kind: "all" };
/** Lo que necesita la edición: solo llega al GM, y no cuando «ve como» otro. */
export type TimelineEditing = {
  calendars: Calendar[];
  groups: AudienceGroups;
  expansions: ExpansionOption[];
};

// al abrir el formulario se lo trae a la vista (puede haberse abierto desde un detalle de más abajo)
const reveal = (node: HTMLDivElement | null) => node?.scrollIntoView({ block: "nearest" });

// La pantalla «Línea de tiempo»: elegir línea, verla como lista o dibujada, moverse y ver el detalle de un evento.
export function TimelineScreen({
  worldSlug,
  timelines,
  calendar,
  data,
  editing,
  journalEntries,
}: {
  worldSlug: string;
  timelines: TimelineInfo[];
  calendar: Calendar;
  data: Timeline;
  editing?: TimelineEditing | undefined;
  /** Solo para el jugador que puede pedir información desde un «???». */
  journalEntries?: { id: string; title: string }[] | undefined;
}) {
  const router = useRouter();
  const { lanes, campaigns } = data;
  // el filtro es solo del GM; lo que se muestra sale de lo que la base ya dejó pasar
  const [chosenFilter, setFilter] = useState<ScopeFilter>(EVERYTHING);
  const isGm = editing !== undefined;
  const filter = useMemo(
    () => (isGm ? validFilter(chosenFilter, campaigns) : EVERYTHING),
    [isGm, chosenFilter, campaigns],
  );
  const events = useMemo(
    () => filterEvents(data.events, campaigns, filter),
    [data.events, campaigns, filter],
  );
  const marks = useMemo(() => scopeMarks(campaigns, filter), [campaigns, filter]);
  const markDays = useMemo(() => marks.map((mark) => mark.day), [marks]);
  const view = useTimelineView(calendar, events, markDays);
  const [form, setForm] = useState<EventInitial | null>(null);
  const [settings, setSettings] = useState(false);
  const [predefined, setPredefined] = useState(false);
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

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex max-w-full min-w-0 items-center gap-2 text-sm">
          <span className="sr-only">{text.picker}</span>
          {/* el nombre de la línea como pastilla (mockup v3, estilo vvd): se cambia desde acá */}
          <select
            value={data.timeline.id}
            onChange={(event) => router.push(`/w/${worldSlug}/linea?linea=${event.target.value}`)}
            className="border-wiki-glass-line bg-wiki-glass-strong text-wiki-text h-[34px] max-w-full min-w-0 rounded-[10px] border px-3 text-sm font-bold"
          >
            {timelines.map((one) => (
              <option key={one.id} value={one.id}>
                {one.name}
              </option>
            ))}
          </select>
        </label>
        <TimelineControls view={view} />
      </div>

      <ScopeControls
        worldSlug={worldSlug}
        calendar={calendar}
        campaigns={campaigns}
        filter={filter}
        onFilter={(next) => {
          // lo marcado que el filtro esconde no se cambia sin verlo
          setMarked(new Set());
          view.select(null);
          setFilter(next);
        }}
        canEdit={editing !== undefined}
      />

      {editing && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => openForm({ timelineId: data.timeline.id })}
            className={button}
          >
            {es.timeline.edit.newEvent}
          </button>
          <button
            type="button"
            aria-expanded={settings}
            onClick={() => setSettings(!settings)}
            className={button}
          >
            {es.timeline.edit.settings}
          </button>
          <button
            type="button"
            aria-expanded={predefined}
            onClick={() => setPredefined(!predefined)}
            className={button}
          >
            {es.quests.predefined.button}
          </button>
        </div>
      )}

      {editing && predefined && (
        <PredefinedEvents
          worldSlug={worldSlug}
          campaigns={campaigns}
          filter={filter}
          preferTimelineId={data.timeline.id}
          onClose={() => setPredefined(false)}
        />
      )}

      {editing && settings && (
        <TimelineSettings
          worldSlug={worldSlug}
          timelines={timelines}
          calendars={editing.calendars}
          groups={editing.groups}
          current={{ timeline: data.timeline, lanes }}
        />
      )}

      {editing && form && (
        <div key={form.id ?? "new"} ref={reveal} className="scroll-my-16">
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

      {data.timeline.description && (
        <p className="text-wiki-muted text-sm break-words">{data.timeline.description}</p>
      )}

      <TimelineJump view={view} calendar={calendar} />

      {events.length === 0 && marks.length === 0 ? (
        <p className="text-wiki-muted">{text.noEvents}</p>
      ) : (
        <TimelineBody
          view={view}
          calendar={calendar}
          lanes={lanes}
          events={events}
          marks={marks}
          marked={marked}
          onToggle={editing ? toggle : undefined}
          // lo marcado que el filtro esconde no se cambia sin verlo
          onFilter={() => setMarked(new Set())}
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

      <TimelinePanels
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
    </div>
  );
}
