"use client";

import { useState } from "react";
import type { Calendar } from "@/engines/calendar";
import { eventSpan } from "@/engines/timeline";
import { es } from "@/i18n/es";
import { eraName, eventDateText } from "@/lib/timeline/view";
import type { Lane, TimelineEvent } from "@/lib/timeline/types";
import { LaneName } from "./lane-name";

const text = es.timeline.screen;
const ALL = "all";
const GENERAL = "general";

type Group = { era: string | null; items: { event: TimelineEvent; day: number }[] };

// La vista «Lista»: los eventos por fecha, separados por era, con filtro por carril. Con `onToggle` se pueden marcar.
export function TimelineList({
  calendar,
  lanes,
  events,
  onSelect,
  selected,
  onToggle,
  onFilter,
}: {
  calendar: Calendar;
  lanes: Lane[];
  events: TimelineEvent[];
  onSelect: (id: string) => void;
  selected?: ReadonlySet<string> | undefined;
  onToggle?: ((id: string) => void) | undefined;
  /** Se cambió el carril que se muestra. */
  onFilter?: (() => void) | undefined;
}) {
  const [filter, setFilter] = useState(ALL);
  const byId = new Map(lanes.map((lane) => [lane.id, lane]));
  // si se borró el carril elegido, se vuelve a mostrar todo
  const lane = filter === GENERAL || byId.has(filter) ? filter : ALL;
  const matches = (event: TimelineEvent) => {
    if (lane === ALL) return true;
    return lane === GENERAL ? !byId.has(event.laneId ?? "") : event.laneId === lane;
  };

  const groups: Group[] = [];
  events
    .filter(matches)
    .map((event) => ({ event, day: eventSpan(calendar, event).from }))
    .sort((a, b) => a.day - b.day || a.event.title.localeCompare(b.event.title))
    .forEach((item) => {
      const era = eraName(calendar, item.day);
      const last = groups.at(-1);
      if (last && last.era === era) last.items.push(item);
      else groups.push({ era, items: [item] });
    });

  return (
    <div className="flex flex-col gap-3">
      {lanes.length > 0 && (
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
      {groups.length === 0 && <p className="text-wiki-muted text-sm">{text.noEvents}</p>}
      {groups.map((group) => (
        <section key={group.items[0]!.event.id} className="flex flex-col gap-1">
          {group.era && (
            <h2 className="border-wiki-border text-wiki-muted border-b text-xs tracking-wide uppercase">
              {group.era}
            </h2>
          )}
          <ul className="flex flex-col gap-1">
            {group.items.map(({ event, day }) => (
              <li key={event.id} data-day={day} className="flex items-start gap-2">
                {onToggle && (
                  <input
                    type="checkbox"
                    aria-label={text.mark(event.title)}
                    checked={selected?.has(event.id) ?? false}
                    onChange={() => onToggle(event.id)}
                    className="mt-3"
                  />
                )}
                <button
                  type="button"
                  onClick={() => onSelect(event.id)}
                  className="border-wiki-border hover:bg-wiki-hover rounded-wiki flex min-h-11 min-w-0 flex-1 flex-col items-start border px-3 py-1 text-left"
                >
                  <span className="text-wiki-muted text-xs">{eventDateText(calendar, event)}</span>
                  <span className="max-w-full font-bold break-words">{event.title}</span>
                  {lanes.length > 0 && (
                    <span className="text-wiki-muted flex max-w-full text-xs">
                      <LaneName lane={byId.get(event.laneId ?? "")} />
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
