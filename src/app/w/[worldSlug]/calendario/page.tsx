import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CalendarScreen } from "@/components/calendar/calendar-screen";
import { es } from "@/i18n/es";
import { calendarEvents } from "@/lib/calendar/day-events";
import type { ScopeFilter } from "@/lib/timeline/partidas";
import { getCalendars } from "@/server/queries/calendars";
import { getPlaythroughScope } from "@/server/queries/playthrough-scope";
import { getTimeline, listTimelines } from "@/server/queries/timelines";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";

export const metadata: Metadata = { title: `${es.calendar.screen.title} — ${es.app.name}` };

// El calendario del mundo, para todos los miembros. Qué lunas y qué eventos llegan lo decide la base («Ver como…»
// incluido): lo secreto, solo al GM.
export default function CalendarPage(props: PageProps<"/w/[worldSlug]/calendario">) {
  return (
    <Suspense fallback={<p className="text-wiki-muted">{es.panel.loading}</p>}>
      <CalendarContent params={props.params} />
    </Suspense>
  );
}

async function CalendarContent({ params }: { params: Promise<{ worldSlug: string }> }) {
  const { worldSlug } = await params;
  const world = await getWorldContext(worldSlug);
  if (!world) notFound();
  const viewAs = await getViewAs(world);
  const [calendars, timelines, scope] = await Promise.all([
    getCalendars(world.id, viewAs?.id),
    listTimelines(world.id, viewAs?.id),
    getPlaythroughScope(world, viewAs),
  ]);

  if (!calendars || calendars.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="font-display text-wiki-title text-3xl font-bold">
          {es.calendar.screen.title}
        </h1>
        {calendars === null ? (
          <p role="alert" className="text-wiki-danger text-sm">
            {es.calendar.screen.loadError}
          </p>
        ) : world.myRole === "gm" && !viewAs ? (
          <Link
            href={`/w/${world.slug}/ajustes/calendarios`}
            className="text-wiki-link self-start hover:underline"
          >
            {es.calendar.screen.create}
          </Link>
        ) : (
          <p className="text-wiki-muted">{es.calendar.screen.empty}</p>
        )}
      </div>
    );
  }

  const lines = await Promise.all((timelines ?? []).map((one) => getTimeline(one.id, viewAs?.id)));
  // el mismo recorte que el resto de la app: con una partida en curso, el GM ve lo de ella y lo común
  const filter: ScopeFilter = scope
    ? { kind: "playthrough", id: scope.playthroughId }
    : { kind: "all" };
  const { events, todays } = calendarEvents(
    lines.filter((line) => line !== null),
    calendars,
    filter,
  );
  const mine = viewAs
    ? undefined
    : world.myParticipations.find((one) => one.id === world.activeParticipationId)?.playthroughId;
  const start = todays.find((one) => one.id === `today:${mine}`) ?? todays[0];

  return (
    <div className="flex flex-col gap-2">
      <CalendarScreen
        worldSlug={world.slug}
        calendars={calendars}
        events={events}
        todays={todays}
        startDay={start?.day ?? null}
      />
      {(timelines === null || lines.includes(null)) && (
        <p role="alert" className="text-wiki-danger text-sm">
          {es.calendar.screen.eventsError}
        </p>
      )}
    </div>
  );
}
