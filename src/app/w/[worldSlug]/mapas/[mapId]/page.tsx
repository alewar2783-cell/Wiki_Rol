import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { type ReactNode, Suspense } from "react";
import { z } from "zod";
import { AtlasEditor } from "@/components/atlas/atlas-editor";
import { AtlasScreen } from "@/components/atlas/atlas-screen";
import type { MapGmTools } from "@/components/maps/map-editor-panel";
import { MapScreen } from "@/components/maps/map-screen";
import { es } from "@/i18n/es";
import { pageHref } from "@/lib/page-path";
import type { MapData } from "@/lib/maps/types";
import { getAtlas, getAtlasGmInfo, openAtlas } from "@/server/queries/atlas";
import { getExpansions } from "@/server/queries/expansions";
import { getFogForViewer } from "@/server/queries/map-fog";
import {
  getMapData,
  getMapEditedFlags,
  getMapGmInfo,
  getMapList,
  getPageTitles,
} from "@/server/queries/maps";
import { getAudienceOptions } from "@/server/queries/pages";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";

export const metadata: Metadata = { title: `${es.maps.title} — ${es.app.name}` };

// Un mapa del mundo. Si no existe o quien mira no lo ve (RLS), es una página que no existe. `?desde=<mapId>` lo pone
// un pin de otro mapa: sirve solo para ofrecer «Volver a …». El modo edición es solo del GM (y no en «Ver como…»).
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

  // Un mapa del atlas se abre con el visor que se acerca. `?vista=imagen` lleva al de siempre, donde el GM decide quién lo ve
  const viewAs = await getViewAs(world);
  const gmEditor = world.myRole === "gm" && !viewAs;
  // `?vista=editar` es el editor. Si la base no lo abre (no es un atlas, o falta la migración), sigue con el visor
  const opened = gmEditor && query.vista === "editar" ? await openAtlas(world.id, data.id) : null;
  if (opened) {
    return (
      <MapPanel data={data} worldSlug={world.slug}>
        <AtlasEditor
          key={data.id}
          opened={opened}
          mapId={data.id}
          worldId={world.id}
          worldSlug={world.slug}
        />
      </MapPanel>
    );
  }
  const atlas = await getAtlas(world.id, data.id, viewAs?.id);
  const asImage = gmEditor && query.vista === "imagen";
  if (atlas && !asImage) {
    const playthrough = world.currentPlaythrough;
    const [info, groups] = gmEditor
      ? await Promise.all([
          getAtlasGmInfo(world.id, playthrough?.id ?? null),
          getAudienceOptions(world.id),
        ])
      : [null, null];
    return (
      <MapPanel
        data={data}
        worldSlug={world.slug}
        action={
          gmEditor && (
            <>
              <Link
                href={`/w/${world.slug}/mapas/${data.id}?vista=editar`}
                className="btn btn-sm hidden md:pointer-fine:inline-flex"
              >
                {es.maps.atlas.edit.open}
              </Link>
              <Link href={`/w/${world.slug}/mapas/${data.id}?vista=imagen`} className="btn btn-sm">
                {es.maps.atlas.asImage}
              </Link>
            </>
          )
        }
      >
        <AtlasScreen
          atlas={atlas}
          worldId={world.id}
          worldSlug={world.slug}
          gm={
            info && groups
              ? {
                  info,
                  groups,
                  playthrough: playthrough && { id: playthrough.id, name: playthrough.name },
                }
              : undefined
          }
        />
      </MapPanel>
    );
  }

  // El mapa de origen solo cuenta si es otro mapa y quien mira lo ve; si no, no hay «Volver»
  const from = typeof query.desde === "string" ? query.desde : null;
  const origin =
    from && from !== data.id && z.uuid().safeParse(from).success
      ? await getMapData(worldSlug, from)
      : null;

  // Las herramientas de edición solo se cargan para el GM, y no en «Ver como…» (como el alta de mapas)
  const initialFog = await getFogForViewer(world, mapId); // la niebla de quien mira: la de otras partidas no sale del servidor
  const tools: MapGmTools | undefined = gmEditor ? await loadTools(world, data) : undefined;

  return (
    <MapPanel
      data={data}
      worldSlug={world.slug}
      action={
        atlas && (
          <Link href={`/w/${world.slug}/mapas/${data.id}`} className="btn btn-sm">
            {es.maps.atlas.asAtlas}
          </Link>
        )
      }
    >
      <MapScreen
        data={data}
        worldSlug={world.slug}
        backTo={origin ? { mapId: origin.id, name: origin.name } : undefined}
        tools={tools}
        initialFog={initialFog}
      />
    </MapPanel>
  );
}

/** El mapa ocupa todo el panel, sin su margen; arriba, su nombre y su página. */
function MapPanel({
  data,
  worldSlug,
  action,
  children,
}: {
  data: MapData;
  worldSlug: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="absolute inset-0 flex flex-col overflow-hidden md:rounded-b-[var(--wiki-radius-panel)]">
      <header className="flex shrink-0 flex-wrap items-baseline gap-x-4 gap-y-1 px-4 py-2">
        <h1 className="text-lg font-bold break-words">{data.name}</h1>
        {data.page && (
          <Link
            href={pageHref(worldSlug, data.page.id, data.page.title)}
            className="text-wiki-link text-sm hover:underline"
          >
            {es.maps.page(data.page.title)}
          </Link>
        )}
        {action}
      </header>
      {children}
    </div>
  );
}

async function loadTools(
  world: NonNullable<Awaited<ReturnType<typeof getWorldContext>>>,
  data: MapData,
): Promise<MapGmTools | undefined> {
  const pageIds = data.pins.flatMap((pin) =>
    pin.target.kind === "page" ? [pin.target.pageId] : [],
  );
  const [info, groups, expansions, maps, pageTitles] = await Promise.all([
    getMapGmInfo(data.id),
    getAudienceOptions(world.id),
    getExpansions(world.id),
    getMapList(world.id),
    getPageTitles(world.id, pageIds),
  ]);
  if (!info) return undefined; // no es el GM del mundo (la base lo comprueba): sin edición
  // Solo el GM llega hasta aquí: qué imágenes del mapa salieron del editor de imágenes (F9a)
  const edited = await getMapEditedFlags(data);
  return {
    info,
    edited,
    groups,
    expansions,
    maps: maps.map((map) => ({ id: map.id, name: map.name })),
    pageTitles,
  };
}
