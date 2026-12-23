import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { WorldGraph } from "@/components/graph/world-graph";
import { CompassIcon } from "@/components/icons/compass";
import { type WorldLink, WorldLinks } from "@/components/world-home/world-links";
import { type WorldMap, WorldMaps } from "@/components/world-home/world-maps";
import { es } from "@/i18n/es";
import { esCombat } from "@/i18n/combat";
import { parseGraphParams } from "@/lib/graph/params";
import { filterGraphByScope } from "@/lib/graph/scope";
import { isGlobalLine } from "@/lib/timeline/overview";
import { getCalendars } from "@/server/queries/calendars";
import { getWorldCombatSettings } from "@/server/queries/combat";
import { listDungeons } from "@/server/queries/dungeons";
import { getGraph } from "@/server/queries/graph";
import { getGraphImages } from "@/server/queries/graph-images";
import { getMapGmInfo, getMapList } from "@/server/queries/maps";
import { getPageScopes, getPlaythroughScope } from "@/server/queries/playthrough-scope";
import { countOpenQuests } from "@/server/queries/quests";
import { listTimelines } from "@/server/queries/timelines";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext, type WorldContext } from "@/server/queries/worlds";

export const metadata: Metadata = { title: `${es.worldHome.title} — ${es.app.name}` };

const t = es.worldHome;
type ViewAs = { id: string } | null;

// La pantalla Mundo: las herramientas, el grafo y, al final, los mapas (pedido del dueño, 2026-12-21).
export default function WorldHomePage(props: PageProps<"/w/[worldSlug]/mundo">) {
  return (
    <Suspense fallback={<p className="text-wiki-muted">{es.panel.loading}</p>}>
      <WorldHomeContent params={props.params} />
    </Suspense>
  );
}

async function WorldHomeContent({ params }: { params: Promise<{ worldSlug: string }> }) {
  const { worldSlug } = await params;
  const world = await getWorldContext(worldSlug);
  if (!world) notFound();
  const viewAs = await getViewAs(world);
  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-display text-wiki-title text-[34px] leading-[1.1] font-bold">
        {t.title}
      </h1>
      <section aria-labelledby="mundo-mas" className="flex flex-col gap-3">
        <h2
          id="mundo-mas"
          className="font-display border-wiki-glass-line flex items-center gap-2 border-b pb-2 text-[21px] leading-tight font-bold"
        >
          <CompassIcon size={18} className="text-wiki-muted" />
          {t.more}
        </h2>
        <Links world={world} viewAs={viewAs} />
      </section>
      {/* El grafo tarda más que el resto: no lo hace esperar */}
      <Suspense fallback={null}>
        <GraphSection world={world} viewAs={viewAs} />
      </Suspense>
      <Suspense fallback={null}>
        <MapsSection world={world} viewAs={viewAs} />
      </Suspense>
    </div>
  );
}

async function Links({ world, viewAs }: { world: WorldContext; viewAs: ViewAs }) {
  const editing = world.myRole === "gm" && !viewAs;
  const [timelines, calendars, quests, dungeons, combat] = await Promise.all([
    listTimelines(world.id, viewAs?.id).catch(() => null),
    getCalendars(world.id, viewAs?.id),
    countOpenQuests(world, viewAs?.id),
    editing ? listDungeons(world.id) : null,
    getWorldCombatSettings(world.id).catch(() => null),
  ]);
  const root = `/w/${world.slug}`;
  const lines = timelines ?? [];
  const links: (WorldLink | false)[] = [
    {
      id: "calendar",
      href: `${root}/calendario`,
      title: es.nav.calendar,
      note: calendars?.[0]?.name ?? "",
    },
    {
      id: "timelines",
      href: `${root}/linea`,
      title: es.timeline.lines.menu,
      note:
        timelines === null
          ? ""
          : t.lines(
              lines.length,
              lines.some((one) => isGlobalLine(one.name, world.name)),
            ),
    },
    // Para todos, igual que en la lista lateral
    combat?.system === "rolleandou" && {
      id: "combat",
      href: `${root}/combate`,
      title: es.nav.liveCombat,
      note: t.combatNote,
    },
    { id: "roulette", href: `${root}/ruleta`, title: es.nav.roulette, note: t.rouletteNote },
    { id: "boards", href: `${root}/tableros`, title: t.boards, note: t.boardsNote },
    {
      id: "quests",
      href: `${root}/misiones`,
      title: es.nav.quests,
      note: quests === null ? "" : t.openQuests(quests),
    },
    { id: "catalog", href: `${root}/catalogo`, title: es.nav.catalog, note: t.catalogNote },
    dungeons !== null && {
      id: "dungeons",
      href: `${root}/mazmorras`,
      title: es.nav.dungeons,
      note: t.dungeons(dungeons.length),
    },
    // Solo del GM: un jugador no puede enterarse de que existe
    editing && {
      id: "bestiary",
      href: `${root}/bestiario`,
      title: es.nav.bestiary,
      note: t.bestiaryNote,
    },
    editing &&
      !!combat &&
      combat.system !== "none" && {
        id: "simulator",
        href: `${root}/simulador`,
        title: es.nav.simulator,
        note: esCombat.settings.rolleandou,
      },
    editing && {
      id: "music",
      href: `${root}/musica`,
      title: es.nav.music,
      note: t.musicNote,
    },
    // El GM las tiene en su propio apartado
    !editing && {
      id: "requests",
      href: `${root}/solicitudes`,
      title: es.nav.requests,
      note: t.requestsNote,
    },
  ];
  return (
    <WorldLinks
      links={links.filter((one) => one !== false)}
      lines={
        lines.length > 1 ? { worldSlug: world.slug, worldName: world.name, timelines: lines } : null
      }
    />
  );
}

async function GraphSection({ world, viewAs }: { world: WorldContext; viewAs: ViewAs }) {
  const [full, scope] = await Promise.all([
    getGraph(world.id, parseGraphParams({}), viewAs?.id),
    getPlaythroughScope(world, viewAs),
  ]);
  const data =
    full && scope ? filterGraphByScope(full, scope, await getPageScopes(world.id)) : full;
  // Un mundo sin conexiones todavía no lo muestra
  if (!data || data.edges.length === 0) return null;
  const images = await getGraphImages(data, viewAs?.id);
  return (
    <section className="min-w-0">
      <WorldGraph data={data} worldSlug={world.slug} images={images} />
    </section>
  );
}

async function MapsSection({ world, viewAs }: { world: WorldContext; viewAs: ViewAs }) {
  const editing = world.myRole === "gm" && !viewAs;
  const root = `/w/${world.slug}`;
  // «Ver como…»: la lista llega con los permisos del GM, así que no se nombra ningún mapa (igual que en la lista lateral)
  const list = viewAs ? null : await getMapList(world.id);
  const infos = editing && list ? await Promise.all(list.map((map) => getMapGmInfo(map.id))) : [];
  const maps =
    list?.map((map, index): WorldMap => {
      const info = infos[index];
      return {
        id: map.id,
        name: map.name,
        href: `${root}/mapas/${map.id}`,
        thumb: `${root}/mapa/${map.baseAssetId}?t=thumb`,
        note: info
          ? t.mapNote(Object.keys(info.pins).length, Object.keys(info.layers).length)
          : (map.expansionName ?? ""),
        hidden: info?.map.visibility === "gm",
      };
    }) ?? null;
  return (
    <WorldMaps
      maps={maps}
      allHref={`${root}/mapas`}
      create={editing ? { worldId: world.id, worldSlug: world.slug } : null}
    />
  );
}
