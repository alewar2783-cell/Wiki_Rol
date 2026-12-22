import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { ParallelTimelines } from "@/components/timeline/parallel-timelines";
import { TimelineScreen } from "@/components/timeline/timeline-screen";
import { TimelineSettings } from "@/components/timeline/timeline-settings";
import { es } from "@/i18n/es";
import { orderTimelines } from "@/lib/timeline/overview";
import { getCalendars } from "@/server/queries/calendars";
import { getExpansions } from "@/server/queries/expansions";
import { getJournalEntries } from "@/server/queries/journals";
import { getAudienceOptions } from "@/server/queries/pages";
import { getTimeline, listTimelines } from "@/server/queries/timelines";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";

const text = es.timeline.screen;

export const metadata: Metadata = { title: `${text.title} — ${es.app.name}` };

// La línea de tiempo del mundo (F11b). Qué líneas, carriles y eventos llegan lo decide la base («Ver como…» incluido).
export default function TimelinePage(props: PageProps<"/w/[worldSlug]/linea">) {
  return (
    <Suspense fallback={<p className="text-wiki-muted">{es.panel.loading}</p>}>
      <TimelineContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function TimelineContent({
  params,
  searchParams,
}: {
  params: Promise<{ worldSlug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ worldSlug }, query] = await Promise.all([params, searchParams]);
  const world = await getWorldContext(worldSlug);
  if (!world) notFound();
  const viewAs = await getViewAs(world);
  const [timelines, calendars] = await Promise.all([
    listTimelines(world.id, viewAs?.id),
    getCalendars(world.id, viewAs?.id),
  ]);
  const parallel = query.vista === "todas" && !!timelines?.length;
  // El id de la dirección solo vale si es una de las líneas que ve quien mira; sin él se abre la Global
  const wanted = parallel
    ? undefined
    : (timelines?.find((one) => one.id === query.linea) ??
      orderTimelines(timelines ?? [], world.name)[0]);
  // la dirección siempre dice qué línea se ve: si no, al reordenarlas (o crear otra) la pantalla saltaría
  if (wanted && query.linea !== wanted.id) redirect(`/w/${world.slug}/linea?linea=${wanted.id}`);
  const lines = parallel
    ? await Promise.all(timelines!.map((one) => getTimeline(one.id, viewAs?.id)))
    : [];
  const data = wanted ? await getTimeline(wanted.id, viewAs?.id) : null;
  const calendar = calendars?.find((one) => one.id === data?.timeline.calendarId);
  // null: no es el GM, o está «viendo como»
  const editing =
    world.myRole === "gm" && !viewAs && calendars
      ? await Promise.all([getAudienceOptions(world.id), getExpansions(world.id)]).then(
          ([groups, expansions]) => ({ calendars, groups, expansions }),
        )
      : null;
  // como en una página: pide un jugador con personaje elegido (el GM «viendo como», no)
  const journalEntries =
    world.myRole !== "gm" && !viewAs && world.activeParticipationId
      ? await getJournalEntries(world.activeParticipationId)
      : undefined;
  const shown = lines.filter((line) => line !== null);
  const failed = timelines === null || calendars === null || wanted !== undefined || parallel;

  return (
    <div className="mx-auto flex w-full max-w-[var(--canvas-max-width)] min-w-0 flex-col gap-4">
      <h1 className="text-2xl font-bold">{text.title}</h1>
      {parallel && calendars && shown.length === lines.length && calendars.length > 0 ? (
        <ParallelTimelines
          worldSlug={world.slug}
          worldName={world.name}
          timelines={timelines!}
          lines={shown}
          calendars={calendars}
          isGm={editing !== null}
          journalEntries={journalEntries}
        />
      ) : timelines && data && calendar ? (
        // al cambiar de línea se empieza de cero (zoom, filtro y detalle)
        <TimelineScreen
          key={data.timeline.id}
          worldSlug={world.slug}
          worldName={world.name}
          timelines={timelines}
          calendar={calendar}
          data={data}
          editing={editing ?? undefined}
          journalEntries={journalEntries}
        />
      ) : failed ? (
        <p role="alert" className="text-wiki-danger text-sm">
          {text.loadError}
        </p>
      ) : !editing ? (
        <p className="text-wiki-muted">{text.empty}</p>
      ) : editing.calendars.length === 0 ? (
        <Link
          href={`/w/${world.slug}/ajustes/calendarios`}
          className="text-wiki-link self-start hover:underline"
        >
          {text.needCalendar}
        </Link>
      ) : (
        <>
          <p className="text-wiki-muted">{text.noTimelines}</p>
          <TimelineSettings
            worldSlug={world.slug}
            timelines={[]}
            calendars={editing.calendars}
            groups={editing.groups}
            current={null}
          />
        </>
      )}
    </div>
  );
}
