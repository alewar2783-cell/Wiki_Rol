import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { MapViewer } from "@/components/maps/map-viewer";
import { es } from "@/i18n/es";
import { pageHref } from "@/lib/page-path";
import { getMapData } from "@/server/queries/maps";
import { getWorldContext } from "@/server/queries/worlds";

export const metadata: Metadata = { title: `${es.maps.title} — ${es.app.name}` };

// Un mapa del mundo. Si no existe o quien mira no lo ve (RLS), es una página que no existe. `?desde=<mapId>` lo pone
// un pin de otro mapa: sirve solo para ofrecer «Volver a …». (El modo edición del GM llega con la Tarea 8.)
export default function MapPage(props: PageProps<"/w/[worldSlug]/mapas/[mapId]">) {
  return (
    <Suspense fallback={<p className="text-wiki-muted">{es.panel.loading}</p>}>
      <MapContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function MapContent({
  params,
  searchParams,
}: {
  params: Promise<{ worldSlug: string; mapId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ worldSlug, mapId }, query] = await Promise.all([params, searchParams]);
  const world = await getWorldContext(worldSlug);
  if (!world) notFound();
  const data = await getMapData(worldSlug, mapId);
  if (!data) notFound();

  // El mapa de origen solo cuenta si es otro mapa y quien mira lo ve; si no, no hay «Volver»
  const from = typeof query.desde === "string" ? query.desde : null;
  const origin =
    from && from !== data.id && z.uuid().safeParse(from).success
      ? await getMapData(worldSlug, from)
      : null;

  return (
    <div className="flex flex-col gap-3">
      <header className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h1 className="text-2xl font-bold">{data.name}</h1>
        {data.page && (
          <Link
            href={pageHref(world.slug, data.page.id, data.page.title)}
            className="text-wiki-link text-sm hover:underline"
          >
            {es.maps.page(data.page.title)}
          </Link>
        )}
      </header>
      <MapViewer
        data={data}
        worldSlug={world.slug}
        backTo={origin ? { mapId: origin.id, name: origin.name } : undefined}
      />
    </div>
  );
}
