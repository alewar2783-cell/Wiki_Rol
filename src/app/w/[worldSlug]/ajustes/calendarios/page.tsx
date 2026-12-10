import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CalendarEditor } from "@/components/calendar/calendar-editor";
import { es } from "@/i18n/es";
import { getCalendars } from "@/server/queries/calendars";
import { getWorldContext } from "@/server/queries/worlds";

export const metadata: Metadata = { title: `${es.calendar.editor.title} — ${es.app.name}` };

// Editor de calendarios (solo el GM).
export default function CalendarSettingsPage(
  props: PageProps<"/w/[worldSlug]/ajustes/calendarios">,
) {
  return (
    <Suspense fallback={<p className="text-wiki-muted">{es.panel.loading}</p>}>
      <CalendarSettingsContent params={props.params} />
    </Suspense>
  );
}

async function CalendarSettingsContent({ params }: { params: Promise<{ worldSlug: string }> }) {
  const { worldSlug } = await params;
  const world = await getWorldContext(worldSlug);
  if (!world || world.myRole !== "gm") notFound();
  const calendars = await getCalendars(world.id);

  return (
    <div className="mx-auto flex max-w-[var(--canvas-max-width)] flex-col gap-4">
      <Link
        href={`/w/${world.slug}/ajustes`}
        className="text-wiki-link self-start text-sm hover:underline"
      >
        {es.calendar.editor.back}
      </Link>
      <h1 className="text-2xl font-bold">{es.calendar.editor.title}</h1>
      {calendars === null ? (
        <p role="alert" className="text-wiki-danger text-sm">
          {es.calendar.screen.loadError}
        </p>
      ) : (
        <CalendarEditor worldSlug={world.slug} calendars={calendars} />
      )}
    </div>
  );
}
