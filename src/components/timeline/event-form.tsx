"use client";

import { useState } from "react";
import { DateInput } from "@/components/calendar/date-input";
import { PageSearch, type PickedPage } from "@/components/maps/page-search";
import { VisibilityPicker } from "@/components/visibility/visibility-picker";
import type { Calendar } from "@/engines/calendar";
import { es } from "@/i18n/es";
import {
  draftFrom,
  type EventDraft,
  eventFromDraft,
  type EventInitial,
  lineWarning,
  pageToSend,
} from "@/lib/timeline/form";
import type { Lane, TimelineInfo } from "@/lib/timeline/types";
import type { AudienceGroups } from "@/lib/visibility";
import { deleteEvent, saveEvent } from "@/server/actions/timelines";
import type { ExpansionOption } from "@/server/queries/expansions";
import { button, danger, field, heading, primary } from "./styles";
import { useTimelineRun } from "./use-timeline-run";

const text = es.timeline.edit;

// Crear o editar un evento. No depende de la pantalla de la línea: recibe las líneas que se pueden elegir con sus
// calendarios y carriles. Sin <form>: Enter en un campo no envía nada.
export function EventForm({
  worldSlug,
  timelines,
  calendars,
  lanes,
  groups,
  expansions,
  initial,
  onDone,
}: {
  worldSlug: string;
  /** Las líneas donde puede ir; un evento guardado no cambia de línea. */
  timelines: TimelineInfo[];
  calendars: Calendar[];
  /** Los carriles de cada línea, por id de línea. */
  lanes: Record<string, Lane[]>;
  groups: AudienceGroups;
  expansions: ExpansionOption[];
  initial: EventInitial;
  onDone: () => void;
}) {
  const [timelineId, setTimelineId] = useState(initial.timelineId ?? timelines[0]?.id ?? "");
  const timeline = timelines.find((one) => one.id === timelineId) ?? timelines[0];
  const own = lanes[timeline?.id ?? ""] ?? [];
  const calendar = calendars.find((one) => one.id === timeline?.calendarId);
  const [draft, setDraft] = useState(() => draftFrom(initial, own));
  // undefined: no se tocó el buscador
  const [picked, setPicked] = useState<PickedPage | null | undefined>(undefined);
  const { run, error, setError, pending } = useTimelineRun();

  if (!timeline || !calendar) return null;
  const edit = (change: Partial<EventDraft>) => setDraft((now) => ({ ...now, ...change }));
  const editing = initial.id !== undefined;
  const pageTitle = picked === undefined ? (initial.pageTitle ?? null) : (picked?.title ?? null);

  const save = async () => {
    const result = eventFromDraft(calendar, {
      ...draft,
      // al cambiar de línea, el carril elegido ya no existe
      laneId: own.some((lane) => lane.id === draft.laneId) ? draft.laneId : "",
    });
    if (!result.ok) {
      setError(result.error);
      return;
    }
    const pageId = pageToSend(initial, picked);
    const saved = await run(() =>
      saveEvent({
        worldSlug,
        id: initial.id ?? null,
        timelineId: timeline.id,
        ...result.value,
        ...(pageId !== undefined && { pageId }),
      }),
    );
    if (saved) onDone();
  };

  const remove = async () => {
    const id = initial.id;
    if (!id || !window.confirm(text.confirmDeleteEvent(initial.title ?? draft.title))) return;
    if (await run(() => deleteEvent({ worldSlug, id }))) onDone();
  };

  const title = editing ? text.editEvent : text.newEvent;
  const warning = lineWarning(timeline.visibility, draft.visibility.visibility);
  return (
    <section
      aria-label={title}
      className="border-wiki-border bg-wiki-panel rounded-wiki flex min-w-0 flex-col gap-3 border p-3 text-sm"
    >
      <h2 className="font-bold">{title}</h2>

      {!editing && timelines.length > 1 && (
        <label className="flex flex-col gap-1">
          <span className={heading}>{text.timeline}</span>
          <select
            value={timeline.id}
            disabled={pending}
            onChange={(event) => setTimelineId(event.target.value)}
            className={field}
          >
            {timelines.map((one) => (
              <option key={one.id} value={one.id}>
                {one.name}
              </option>
            ))}
          </select>
        </label>
      )}

      <label className="flex flex-col gap-1">
        <span className={heading}>{text.eventTitle}</span>
        <input
          value={draft.title}
          maxLength={120}
          disabled={pending}
          onChange={(event) => edit({ title: event.target.value })}
          className={field}
        />
      </label>

      <div className="grid gap-3 sm:grid-cols-2">
        {(["start", "end"] as const).map((key) => (
          <fieldset key={key} className="flex min-w-0 flex-col gap-1">
            <legend className={`${heading} mb-1`}>{text[key]}</legend>
            <DateInput
              calendar={calendar}
              value={draft[key]}
              onChange={(value) => edit({ [key]: value })}
            />
          </fieldset>
        ))}
      </div>

      {own.length > 0 && (
        <label className="flex flex-col gap-1">
          <span className={heading}>{text.lane}</span>
          <select
            value={draft.laneId}
            disabled={pending}
            onChange={(event) => edit({ laneId: event.target.value })}
            className={field}
          >
            <option value="">{text.noLane}</option>
            {own.map((lane) => (
              <option key={lane.id} value={lane.id}>
                {lane.name}
              </option>
            ))}
          </select>
        </label>
      )}

      <label className="flex flex-col gap-1">
        <span className={heading}>{text.summary}</span>
        <textarea
          value={draft.summary}
          maxLength={500}
          rows={3}
          disabled={pending}
          onChange={(event) => edit({ summary: event.target.value })}
          className={field}
        />
      </label>

      <div className="flex flex-col gap-1">
        <p className={heading}>{text.page}</p>
        <p className="text-xs break-words" aria-live="polite">
          {pageTitle === null ? text.noPage : text.linkedPage(pageTitle)}
        </p>
        <PageSearch worldSlug={worldSlug} onPick={setPicked} disabled={pending} />
        {pageTitle !== null && (
          <button
            type="button"
            disabled={pending}
            onClick={() => setPicked(null)}
            className="text-wiki-link self-start text-xs hover:underline disabled:opacity-60"
          >
            {text.clearPage}
          </button>
        )}
      </div>

      {expansions.length > 0 && (
        <label className="flex flex-col gap-1">
          <span className={heading}>{text.expansion}</span>
          <select
            value={draft.expansionId}
            disabled={pending}
            onChange={(event) => edit({ expansionId: event.target.value })}
            className={field}
          >
            <option value="">{text.noExpansion}</option>
            {expansions.map((expansion) => (
              <option key={expansion.id} value={expansion.id}>
                {expansion.icon ? `${expansion.icon} ` : ""}
                {expansion.name}
              </option>
            ))}
          </select>
        </label>
      )}

      <VisibilityPicker
        value={draft.visibility}
        groups={groups}
        inheritLabel={text.inheritEvent}
        onChange={(visibility) => edit({ visibility })}
      />
      {warning && (
        <p role="status" className="text-wiki-danger text-xs">
          {warning}
        </p>
      )}

      {error && (
        <p role="alert" className="text-wiki-danger text-xs">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={pending} onClick={() => void save()} className={primary}>
          {pending ? text.saving : text.save}
        </button>
        <button type="button" disabled={pending} onClick={onDone} className={button}>
          {text.cancel}
        </button>
        {editing && (
          <button
            type="button"
            disabled={pending}
            onClick={() => void remove()}
            className={`${danger} ml-auto`}
          >
            {text.deleteEvent}
          </button>
        )}
      </div>
    </section>
  );
}
