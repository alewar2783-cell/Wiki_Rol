"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  TimelineBody,
  TimelineControls,
  TimelineJump,
  TimelinePanels,
  useTimelineView,
} from "@/components/timeline/timeline-view";
import type { Calendar } from "@/engines/calendar";
import { es } from "@/i18n/es";
import type { Column, Entry } from "@/lib/collections/table";
import { pageHref } from "@/lib/page-path";
import type { Lane, TimelineEvent } from "@/lib/timeline/types";

const NO_LANES: Lane[] = [];

/** La columna «Fecha» elegida en la vista; si no está (o el jugador no la ve), la primera que haya. */
export function dateColumnOf(columns: Column[], chosen: string): Column | undefined {
  const dates = columns.filter((column) => column.type === "date");
  return dates.find((column) => column.id === chosen) ?? dates[0];
}

/** Cada entrada con fecha en la columna es un evento con su título y su enlace. */
export function timelineEvents(entries: Entry[], columnId: string): TimelineEvent[] {
  return entries.flatMap((entry) => {
    const { day, precision } = entry.cells[columnId] ?? {};
    if (typeof day !== "number") return [];
    return [
      {
        id: entry.id,
        laneId: null,
        title: entry.title,
        summary: "",
        startDay: day,
        endDay: null,
        precision: precision === "year" || precision === "month" ? precision : "day",
        page: { id: entry.id, title: entry.title, icon: entry.icon },
        playthroughId: null,
        playthroughName: null,
      },
    ];
  });
}

// La colección vista como línea de tiempo (DB-09), con lo que ya llegó filtrado por la base.
export function CollectionTimeline({
  worldSlug,
  columns,
  entries,
  total,
  dateColumn,
  onDateColumn,
}: {
  worldSlug: string;
  columns: Column[];
  /** Las que pasan el filtro y la búsqueda de la colección. */
  entries: Entry[];
  /** Cuántas tiene la colección, sin filtrar. */
  total: number;
  dateColumn: string;
  onDateColumn: (id: string) => void;
}) {
  const column = dateColumnOf(columns, dateColumn);
  if (!column) return <p className="text-wiki-muted text-sm">{es.collections.noDateColumn}</p>;
  if (entries.length === 0) {
    return (
      <p className="text-wiki-muted text-sm">
        {total === 0 ? es.collections.empty : es.collections.noMatches}
      </p>
    );
  }
  const dates = columns.filter((one) => one.type === "date");
  const calendar = column.calendarError ? null : column.calendar;
  const undated = entries.filter((entry) => typeof entry.cells[column.id]?.day !== "number");

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <label className="flex min-w-0 items-center gap-2 text-sm">
        {es.collections.dateColumn}
        <select
          value={column.id}
          onChange={(event) => onDateColumn(event.target.value)}
          className="border-wiki-border bg-wiki-bg rounded-wiki min-w-0 border px-2 py-1"
        >
          {dates.map((one) => (
            <option key={one.id} value={one.id}>
              {one.label}
            </option>
          ))}
        </select>
      </label>
      {calendar ? (
        // otra columna puede ser de otro calendario: se empieza de cero
        <DatedEntries
          key={column.id}
          worldSlug={worldSlug}
          calendar={calendar}
          entries={entries}
          columnId={column.id}
        />
      ) : (
        <p className="text-wiki-muted text-sm">
          {column.calendarError ? es.calendar.date.unavailable : es.calendar.date.deleted}
        </p>
      )}
      {calendar && undated.length > 0 && (
        <section className="flex flex-col gap-1">
          <h3 className="text-wiki-muted text-xs tracking-wide uppercase">
            {es.collections.undated(undated.length)}
          </h3>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {undated.map((entry) => (
              <li key={entry.id} className="max-w-full min-w-0 break-words">
                <Link
                  href={pageHref(worldSlug, entry.id, entry.title)}
                  data-mention-id={entry.id}
                  className="text-wiki-link hover:underline"
                >
                  {entry.title}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function DatedEntries({
  worldSlug,
  calendar,
  entries,
  columnId,
}: {
  worldSlug: string;
  calendar: Calendar;
  entries: Entry[];
  columnId: string;
}) {
  const events = useMemo(() => timelineEvents(entries, columnId), [entries, columnId]);
  const view = useTimelineView(calendar, events);
  // otros eventos (al buscar o filtrar): se vuelve a «ver todo», o podrían quedar fuera de la pantalla
  const ids = events
    .map((event) => event.id)
    .sort()
    .join();
  const [shownIds, setShownIds] = useState(ids);
  if (ids !== shownIds) {
    setShownIds(ids);
    view.showAll();
  }
  if (events.length === 0) {
    return <p className="text-wiki-muted text-sm">{es.collections.noDated}</p>;
  }
  const shared = { view, calendar, lanes: NO_LANES, events };
  return (
    <>
      <TimelineControls view={view} />
      <TimelineJump view={view} calendar={calendar} />
      <TimelineBody {...shared} />
      <TimelinePanels {...shared} worldSlug={worldSlug} />
    </>
  );
}
