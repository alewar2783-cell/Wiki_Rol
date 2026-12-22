import type { Calendar } from "@/engines/calendar";
import { eventSpan } from "@/engines/timeline";
import { filterEvents, type ScopeFilter, scopeMarks } from "@/lib/timeline/partidas";
import { mergeCampaigns } from "@/lib/timeline/overview";
import type { Timeline } from "@/lib/timeline/types";

// Lo que pasa en cada día del calendario: los eventos de las líneas de tiempo y el «hoy» de las partidas. Todo sale de
// lo que la base ya dejó pasar a quien mira.

export type CalendarEvent = {
  id: string;
  title: string;
  /** Números de día, inclusive: valen para cualquier calendario del mundo. */
  from: number;
  to: number;
  /** Se sabe el mes o el año, pero no el día. */
  loose: boolean;
  /** Solo la ve el GM (el dato solo le llega a él). */
  hidden: boolean;
  timelineId: string;
  playthroughName: string | null;
};
export type Today = { id: string; name: string; day: number };

export function calendarEvents(
  timelines: Timeline[],
  calendars: Calendar[],
  filter: ScopeFilter,
): { events: CalendarEvent[]; todays: Today[] } {
  const campaigns = mergeCampaigns(timelines);
  const events = timelines.flatMap(({ timeline, events: own }) => {
    const calendar = calendars.find((one) => one.id === timeline.calendarId);
    if (!calendar) return [];
    return filterEvents(own, campaigns, filter).map((event) => ({
      id: event.id,
      title: event.title,
      ...eventSpan(calendar, event),
      loose: event.precision !== "day",
      hidden: event.visibility === "gm",
      timelineId: timeline.id,
      playthroughName: event.playthroughName,
    }));
  });
  const todays = scopeMarks(campaigns, filter).flatMap((mark) =>
    mark.kind === "today" ? [{ id: mark.key, name: mark.name, day: mark.day }] : [],
  );
  return { events: events.sort((a, b) => a.from - b.from), todays };
}

/** Los que tocan los días de `from` a `to`. */
export const eventsBetween = (events: CalendarEvent[], from: number, to: number) =>
  events.filter((event) => event.from <= to && event.to >= from);
