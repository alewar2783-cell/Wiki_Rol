import { CalendarBlankIcon } from "@/components/icons/calendar-blank";
import Link from "next/link";
import { type Calendar, formatDate } from "@/engines/calendar";
import { es } from "@/i18n/es";
import type { PageTimelineEvent } from "@/lib/timeline/types";

/** La fecha del evento con el calendario de su línea; vacía si ese calendario no está. */
function dateText(event: PageTimelineEvent, calendars: Calendar[]): string {
  const calendar = calendars.find((candidate) => candidate.id === event.calendarId);
  if (!calendar) return "";
  const start = formatDate(calendar, event.startDay, event.precision);
  if (event.endDay === null) return start;
  const end = formatDate(calendar, event.endDay, event.precision);
  return end === start ? start : `${start} – ${end}`;
}

function EventList({
  worldSlug,
  events,
  calendars,
}: {
  worldSlug: string;
  events: PageTimelineEvent[];
  calendars: Calendar[];
}) {
  return (
    <ul className="flex flex-col gap-1">
      {events.map((event) => {
        const date = dateText(event, calendars);
        return (
          <li key={event.id} className="flex flex-wrap items-baseline gap-x-2 text-sm">
            {date && <span className="text-wiki-muted">{date}</span>}
            <Link
              href={`/w/${worldSlug}/linea?linea=${event.timelineId}`}
              className="text-wiki-link min-w-0 break-words hover:underline"
            >
              {event.title}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

// F11c: «En tu partida…» en una página: los eventos de partida que la enlazan. La lista ya llega
// filtrada por la base (solo las partidas de quien mira). El GM ve una sección por partida.
export function PagePlaythroughEvents({
  worldSlug,
  events,
  calendars,
  asGm,
}: {
  worldSlug: string;
  events: PageTimelineEvent[];
  calendars: Calendar[];
  asGm: boolean;
}) {
  if (events.length === 0) return null;
  const groups = asGm
    ? [...Map.groupBy(events, (event) => event.playthroughId)].map(([id, list]) => ({
        id,
        title: es.timeline.page.gm(list[0]?.playthroughName ?? ""),
        list,
      }))
    : [{ id: "mine", title: es.timeline.page.player, list: events }];
  return (
    <section
      aria-labelledby="page-playthrough-title"
      className="border-wiki-border flex flex-col gap-3 border-t pt-4"
    >
      {groups.map((group, index) => (
        <div key={group.id} className="flex flex-col gap-2">
          <h2
            id={index === 0 ? "page-playthrough-title" : undefined}
            className="flex items-center gap-2 text-lg font-bold"
          >
            <CalendarBlankIcon size={18} aria-hidden className="text-wiki-muted shrink-0" />
            {group.title}
          </h2>
          <EventList worldSlug={worldSlug} events={group.list} calendars={calendars} />
        </div>
      ))}
    </section>
  );
}
