"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import type { Calendar } from "@/engines/calendar";
import { es } from "@/i18n/es";
import { mergeCampaigns, orderTimelines, parallelRows } from "@/lib/timeline/overview";
import { type ScopeFilter, scopeMarks } from "@/lib/timeline/partidas";
import type { Lane, Timeline, TimelineEvent, TimelineInfo } from "@/lib/timeline/types";
import { ScopeControls, validFilter } from "./scope-controls";
import { TimelineMenu } from "./timeline-menu";
import {
  TimelineBody,
  TimelineControls,
  TimelineJump,
  TimelinePanels,
  useTimelineView,
} from "./timeline-view";

const text = es.timeline.lines;
const EVERYTHING: ScopeFilter = { kind: "all" };
const chip =
  "border-wiki-glass-line hover:bg-wiki-hover aria-pressed:bg-wiki-selected aria-pressed:border-wiki-glass-line-strong min-h-11 max-w-full truncate rounded-full border px-3 text-sm aria-pressed:font-bold md:min-h-8";

// Todas las líneas en una misma escala, una fila cada una. Solo para mirar: se edita entrando a cada línea.
export function ParallelTimelines({
  worldSlug,
  worldName,
  timelines,
  lines,
  calendars,
  isGm,
  journalEntries,
}: {
  worldSlug: string;
  worldName: string;
  timelines: TimelineInfo[];
  /** Cada línea tal como la entregó la base a quien mira. */
  lines: Timeline[];
  calendars: Calendar[];
  /** El GM sin «ver como»: tiene el filtro por campaña o partida. */
  isGm: boolean;
  journalEntries?: { id: string; title: string }[] | undefined;
}) {
  // una línea cuyo calendario no llegó no se puede fechar
  const ordered = useMemo(
    () =>
      orderTimelines(
        lines.flatMap((line) => {
          const calendar = calendars.find((one) => one.id === line.timeline.calendarId);
          return calendar ? [{ name: line.timeline.name, line, calendar }] : [];
        }),
        worldName,
      ),
    [lines, calendars, worldName],
  );
  const shownLines = useMemo(() => ordered.map((one) => one.line), [ordered]);
  const campaigns = useMemo(() => mergeCampaigns(shownLines), [shownLines]);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [chosenFilter, setFilter] = useState<ScopeFilter>(EVERYTHING);
  const [eras, setEras] = useState(true);
  const filter = isGm ? validFilter(chosenFilter, campaigns) : EVERYTHING;
  const { lanes, events } = useMemo(
    () => parallelRows(shownLines, hidden, campaigns, filter),
    [shownLines, hidden, campaigns, filter],
  );
  const marks = useMemo(() => scopeMarks(campaigns, filter), [campaigns, filter]);
  const markDays = useMemo(() => marks.map((mark) => mark.day), [marks]);
  // el eje y las eras usan el calendario de la primera (la Global); cada evento se fecha con el de su línea
  const axis = ordered[0]?.calendar;
  const calendarOf = useCallback(
    (event: TimelineEvent) =>
      ordered.find((one) => one.line.timeline.id === event.laneId)?.calendar ?? axis!,
    [ordered, axis],
  );
  const view = useTimelineView(axis ?? calendars[0]!, events, markDays, calendarOf);
  if (!axis) return null;

  const toggle = (id: string) => {
    view.select(null);
    setHidden((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  };
  const header = (lane: Lane) => (
    <Link
      href={`/w/${worldSlug}/linea?linea=${lane.id}`}
      className="hover:text-wiki-text flex min-h-11 max-w-full min-w-0 items-center gap-2 md:min-h-8"
    >
      <span className="truncate">{lane.name}</span>
      <span className="shrink-0 font-normal normal-case">
        {es.timeline.screen.cluster(events.filter((event) => event.laneId === lane.id).length)}
      </span>
    </Link>
  );
  const mixed = ordered.some((one) => one.calendar.id !== axis.id);

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <TimelineMenu
          worldSlug={worldSlug}
          worldName={worldName}
          timelines={timelines}
          currentId={null}
        />
        <TimelineControls view={view} />
      </div>

      <div role="group" aria-label={text.show} className="flex min-w-0 flex-wrap gap-1.5">
        {ordered.map(({ line: { timeline } }) => (
          <button
            key={timeline.id}
            type="button"
            aria-pressed={!hidden.has(timeline.id)}
            onClick={() => toggle(timeline.id)}
            className={chip}
          >
            {timeline.name}
          </button>
        ))}
        {view.mode === "canvas" && (
          <button type="button" aria-pressed={eras} onClick={() => setEras(!eras)} className={chip}>
            {text.eras}
          </button>
        )}
      </div>

      <ScopeControls
        worldSlug={worldSlug}
        calendar={axis}
        campaigns={campaigns}
        filter={filter}
        onFilter={(next) => {
          view.select(null);
          setFilter(next);
        }}
        canEdit={isGm}
        onlyFilter
      />

      {mixed && <p className="text-wiki-muted text-xs">{text.axisCalendar(axis.name)}</p>}

      <TimelineJump view={view} calendar={axis} />

      {lanes.length === 0 ? (
        <p className="text-wiki-muted">{text.noneShown}</p>
      ) : (
        <TimelineBody
          view={view}
          calendar={axis}
          calendarOf={calendarOf}
          lanes={lanes}
          events={events}
          marks={marks}
          laneHeader={header}
          hideEras={!eras}
          hideLaneFilter
        />
      )}

      <TimelinePanels
        view={view}
        calendar={axis}
        calendarOf={calendarOf}
        lanes={lanes}
        events={events}
        worldSlug={worldSlug}
        journalEntries={journalEntries}
      />
    </div>
  );
}
