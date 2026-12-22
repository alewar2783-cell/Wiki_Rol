"use client";

import { EyeSlashIcon } from "@/components/icons/eye-slash";
import { useState } from "react";
import { type Calendar, formatDate } from "@/engines/calendar";
import { eventSpan } from "@/engines/timeline";
import { es } from "@/i18n/es";
import type { ScopeMark } from "@/lib/timeline/partidas";
import { eraName, eventDateText } from "@/lib/timeline/view";
import type { Lane, TimelineEvent } from "@/lib/timeline/types";
import { LaneName } from "./lane-name";
import { PlaythroughTag } from "./playthrough-tag";

const text = es.timeline.screen;
const ALL = "all";
const GENERAL = "general";

type Item =
  | { kind: "event"; key: string; event: TimelineEvent; day: number }
  | { kind: "mark"; key: string; mark: ScopeMark; day: number };
type Group = { era: string | null; items: Item[] };

// La vista «Lista»: los eventos por fecha, separados por era, con filtro por carril. Con `onToggle` se pueden marcar.
export function TimelineList({
  calendar,
  lanes,
  events,
  onSelect,
  selected,
  onToggle,
  onFilter,
  marks = [],
  calendarOf,
  hideLaneFilter = false,
}: {
  calendar: Calendar;
  lanes: Lane[];
  events: TimelineEvent[];
  onSelect: (id: string) => void;
  selected?: ReadonlySet<string> | undefined;
  onToggle?: ((id: string) => void) | undefined;
  /** Se cambió el carril que se muestra. */
  onFilter?: (() => void) | undefined;
  /** Inicios de campaña y «hoy»: filas separadoras en su lugar por fecha. */
  marks?: ScopeMark[] | undefined;
  calendarOf?: ((event: TimelineEvent) => Calendar) | undefined;
  /** Cuando las filas ya se eligen afuera (todas en paralelo). */
  hideLaneFilter?: boolean | undefined;
}) {
  const [filter, setFilter] = useState(ALL);
  const byId = new Map(lanes.map((lane) => [lane.id, lane]));
  // si se borró el carril elegido, se vuelve a mostrar todo
  const lane = filter === GENERAL || byId.has(filter) ? filter : ALL;
  const matches = (event: TimelineEvent) => {
    if (lane === ALL) return true;
    return lane === GENERAL ? !byId.has(event.laneId ?? "") : event.laneId === lane;
  };

  const shown = events.filter(matches);
  const items: Item[] = [
    ...shown.map((event) => ({
      kind: "event" as const,
      key: event.id,
      event,
      day: eventSpan(calendarOf?.(event) ?? calendar, event).from,
    })),
    ...marks.map((mark) => ({ kind: "mark" as const, key: mark.key, mark, day: mark.day })),
  ].sort(
    (a, b) =>
      a.day - b.day ||
      // en el mismo día, la marca va antes que los eventos
      Number(b.kind === "mark") - Number(a.kind === "mark") ||
      (a.kind === "event" && b.kind === "event" ? a.event.title.localeCompare(b.event.title) : 0),
  );
  const groups: Group[] = [];
  items.forEach((item) => {
    const era = eraName(calendar, item.day);
    const last = groups.at(-1);
    if (last && last.era === era) last.items.push(item);
    else groups.push({ era, items: [item] });
  });

  return (
    <div className="flex flex-col gap-3">
      {lanes.length > 0 && !hideLaneFilter && (
        <label className="flex min-w-0 items-center gap-2 text-sm">
          {text.laneFilter}
          <select
            value={lane}
            onChange={(change) => {
              setFilter(change.target.value);
              onFilter?.();
            }}
            className="border-wiki-border bg-wiki-canvas rounded-wiki min-w-0 border px-2 py-1"
          >
            <option value={ALL}>{text.allLanes}</option>
            {lanes.map((one) => (
              <option key={one.id} value={one.id}>
                {one.name}
              </option>
            ))}
            <option value={GENERAL}>{text.general}</option>
          </select>
        </label>
      )}
      {shown.length === 0 && <p className="text-wiki-muted text-sm">{text.noEvents}</p>}
      {groups.map((group) => (
        <section key={group.items[0]!.key} className="flex flex-col gap-1">
          {group.era && (
            <h2 className="border-wiki-border text-wiki-muted border-b text-xs tracking-wide uppercase">
              {group.era}
            </h2>
          )}
          <ul className="flex flex-col gap-1">
            {group.items.map((item) =>
              item.kind === "mark" ? (
                <li
                  key={item.key}
                  data-day={item.day}
                  data-mark={item.mark.kind}
                  className="border-wiki-line text-wiki-muted border-y py-0.5 text-center text-xs font-bold break-words"
                >
                  {item.mark.kind === "start"
                    ? es.timeline.scope.startFlag(item.mark.name)
                    : es.timeline.scope.today(item.mark.name)}
                  {" · "}
                  {formatDate(calendar, item.day, "day")}
                </li>
              ) : (
                <li key={item.key} data-day={item.day} className="flex items-start gap-2">
                  {onToggle && (
                    <input
                      type="checkbox"
                      aria-label={text.mark(item.event.title)}
                      checked={selected?.has(item.event.id) ?? false}
                      onChange={() => onToggle(item.event.id)}
                      className="mt-3"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => onSelect(item.event.id)}
                    className="border-wiki-glass-line bg-wiki-glass hover:border-wiki-glass-line-strong flex min-h-11 min-w-0 flex-1 flex-col items-start rounded-xl border px-3 py-1.5 text-left"
                  >
                    <span className="text-wiki-muted text-xs">
                      {eventDateText(calendarOf?.(item.event) ?? calendar, item.event)}
                    </span>
                    <span
                      className={`max-w-full font-bold break-words ${item.event.visibility === "gm" ? "text-wiki-gm" : ""}`}
                    >
                      {item.event.title}
                      {item.event.visibility === "gm" && (
                        <EyeSlashIcon
                          size={14}
                          role="img"
                          aria-label={text.gmOnly}
                          className="ml-1.5 inline"
                        />
                      )}
                    </span>
                    <PlaythroughTag name={item.event.playthroughName} />
                    {lanes.length > 0 && (
                      <span className="text-wiki-muted flex max-w-full text-xs">
                        <LaneName lane={byId.get(item.event.laneId ?? "")} />
                      </span>
                    )}
                  </button>
                </li>
              ),
            )}
          </ul>
        </section>
      ))}
    </div>
  );
}
