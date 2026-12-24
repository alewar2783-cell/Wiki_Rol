import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ImportAtlas } from "@/components/atlas/import-atlas";
import { MapCard } from "@/components/maps/map-card";
import { NewMapButton } from "@/components/maps/new-map-form";
import { es } from "@/i18n/es";
import { getMapGmInfo, getMapList } from "@/server/queries/maps";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";

export const metadata: Metadata = { title: `${es.maps.title} — ${es.app.name}` };

// Los mapas del mundo. Cada persona ve solo los que la base le deja leer (RLS); el GM, todos, y puede crear uno.
export default function MapsPage(props: PageProps<"/w/[worldSlug]/mapas">) {
  return (
    <Suspense fallback={<p className="text-wiki-muted">{es.panel.loading}</p>}>
      <MapsContent params={props.params} />
    </Suspense>
  );
}

async function MapsContent({ params }: { params: Promise<{ worldSlug: string }> }) {
  const { worldSlug } = await params;
  const world = await getWorldContext(worldSlug);
  if (!world) notFound();
  // «Ver como…»: el GM mira sin herramientas de edición
  const viewAs = await getViewAs(world);
  const gmEditor = world.myRole === "gm" && !viewAs;
  const maps = await getMapList(world.id);
  // La insignia de visibilidad es solo del GM: el RPC es por mapa (null = sin insignia)
  const infos = gmEditor
    ? await Promise.all(maps.map((map) => getMapGmInfo(map.id)))
    : maps.map(() => null);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{es.maps.title}</h1>
        {gmEditor && (
          <div className="flex flex-wrap justify-end gap-3">
            <ImportAtlas worldId={world.id} worldSlug={world.slug} />
            <NewMapButton worldId={world.id} worldSlug={world.slug} highlight={maps.length === 0} />
          </div>
        )}
      </div>
      {maps.length === 0 ? (
        <p className="text-wiki-muted">{es.maps.empty}</p>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-4">
          {maps.map((map, index) => (
            <li key={map.id}>
              <MapCard
                map={map}
                href={`/w/${world.slug}/mapas/${map.id}`}
                thumbHref={`/w/${world.slug}/mapa/${map.baseAssetId}?t=thumb`}
                visibility={infos[index]?.map.visibility}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
