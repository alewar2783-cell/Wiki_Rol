import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CalendarScreen } from "@/components/calendar/calendar-screen";
import { es } from "@/i18n/es";
import { getCalendars } from "@/server/queries/calendars";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";

export const metadata: Metadata = { title: `${es.calendar.screen.title} — ${es.app.name}` };

// El calendario del mundo, para todos los miembros. Qué lunas llegan lo decide la base (las secretas, solo al GM).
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
  const calendars = await getCalendars(world.id, viewAs?.id);

  return (
    <div className="mx-auto flex max-w-[var(--canvas-max-width)] flex-col gap-4">
      <h1 className="text-2xl font-bold">{es.calendar.screen.title}</h1>
      {calendars === null ? (
        <p role="alert" className="text-wiki-danger text-sm">
          {es.calendar.screen.loadError}
        </p>
      ) : calendars.length > 0 ? (
        <CalendarScreen calendars={calendars} />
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
