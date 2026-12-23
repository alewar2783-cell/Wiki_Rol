import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EmptyDungeon } from "@/components/dungeons/empty-dungeon";
import { DungeonScreen } from "@/components/dungeons/dungeon-screen";
import { FloorTabs } from "@/components/dungeons/floor-tabs";
import { PlayerDungeonView } from "@/components/dungeons/player-dungeon-view";
import { es } from "@/i18n/es";
import { esDungeons } from "@/i18n/dungeons";
import type { PlayInfo } from "@/lib/dungeons/play-types";
import { partyFloorOf } from "@/lib/dungeons/player-live";
import { pageHref } from "@/lib/page-path";
import { getWorldCombatSettings } from "@/server/queries/combat";
import {
  getDungeonClock,
  getPlaythroughRoster,
  getPlayContext,
  getPlayState,
} from "@/server/queries/dungeon-play";
import { getPlayerDungeon } from "@/server/queries/dungeon-player";
import { getDungeon, getFloorContent } from "@/server/queries/dungeons";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext, type WorldContext } from "@/server/queries/worlds";

export const metadata: Metadata = { title: `${esDungeons.title} — ${es.app.name}` };

// Una mazmorra del mundo. El GM ve el editor; un jugador (o el GM en «Ver como…») ve la vista de jugador, que solo
// muestra lo que el GM reveló a su partida (si no hay nada visible, o no existe, es una página que no existe).
// `?piso=<id>` elige el piso; uno desconocido cae en el primero (editor) o en el que el servidor elija (jugador).
// `?sala=<id>` abre la ficha de esa sala (solo en la pantalla del GM).
export default function DungeonPage(props: PageProps<"/w/[worldSlug]/mazmorras/[dungeonId]">) {
  return (
    <Suspense fallback={<p className="text-wiki-muted">{es.panel.loading}</p>}>
      <DungeonContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function DungeonContent({
  params,
  searchParams,
}: {
  params: Promise<{ worldSlug: string; dungeonId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ worldSlug, dungeonId }, query] = await Promise.all([params, searchParams]);
  const world = await getWorldContext(worldSlug);
  if (!world) notFound();
  const wantedFloor = typeof query.piso === "string" ? query.piso : null;
  if (world.myRole !== "gm" || (await getViewAs(world))) {
    return <PlayerDungeonContent world={world} dungeonId={dungeonId} floorId={wantedFloor} />;
  }
  const dungeon = await getDungeon(world.id, dungeonId);
  if (!dungeon) notFound();

  const floor = dungeon.floors.find((one) => one.id === wantedFloor) ?? dungeon.floors[0];
  const [content, combatSettings] = await Promise.all([
    floor ? getFloorContent(world.id, floor.id) : null,
    getWorldCombatSettings(world.id),
  ]);
  // «Dirigir»: el estado de la partida en curso (sin partida en curso, la pantalla solo avisa)
  const playContext = await getPlayContext(world);
  // y, para ponerles ficha, los jugadores de esa partida (solo se piden acá: la página ya es solo del GM)
  const [state, roster, clock] =
    playContext.reason === null
      ? await Promise.all([
          getPlayState(world.id, dungeon.id, playContext.playthroughId),
          getPlaythroughRoster(world.id, playContext.playthroughId),
          getDungeonClock(world.id, dungeon.id, playContext.playthroughId),
        ])
      : [null, null, null];
  const play: PlayInfo =
    playContext.reason === null && state && roster
      ? {
          playthroughId: playContext.playthroughId,
          playthroughName: playContext.playthroughName,
          state,
          roster,
          clock,
        }
      : null;

  const info = {
    id: dungeon.id,
    name: dungeon.name,
    description: dungeon.description,
    page: dungeon.page,
  };
  const full = floor && content;

  return (
    // Con un piso a la vista, el plano ocupa todo el panel, sin su margen
    <div
      className={
        full
          ? "absolute inset-0 flex flex-col overflow-hidden md:rounded-b-[var(--wiki-radius-panel)]"
          : "flex flex-col gap-3"
      }
    >
      <header
        className={`flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 ${full ? "px-3 pt-2" : ""}`}
      >
        <h1 className={`font-bold break-words ${full ? "text-lg" : "text-2xl"}`}>{dungeon.name}</h1>
        {dungeon.page && (
          <Link
            href={pageHref(world.slug, dungeon.page.id, dungeon.page.title)}
            data-mention-id={dungeon.page.id}
            className="text-wiki-link text-sm hover:underline"
          >
            {esDungeons.pageLink(dungeon.page.title)}
          </Link>
        )}
        {full && <FloorTabs floors={dungeon.floors} currentId={floor.id} />}
      </header>
      {dungeon.description && (
        <p
          title={full ? dungeon.description : undefined}
          className={`text-wiki-muted text-sm whitespace-pre-wrap ${full ? "line-clamp-2 shrink-0 px-3 pt-1" : ""}`}
        >
          {dungeon.description}
        </p>
      )}
      {full ? (
        <DungeonScreen
          dungeon={info}
          floors={dungeon.floors}
          floor={floor}
          content={content}
          worldSlug={world.slug}
          play={play}
          initialRoomId={content.rooms.find((room) => room.id === query.sala)?.id ?? null}
          combat={combatSettings.system === "rolleandou"}
        />
      ) : (
        <EmptyDungeon worldSlug={world.slug} dungeon={info} />
      )}
    </div>
  );
}

async function PlayerDungeonContent({
  world,
  dungeonId,
  floorId,
}: {
  world: WorldContext;
  dungeonId: string;
  floorId: string | null;
}) {
  let result = await getPlayerDungeon(world, dungeonId, floorId);
  // Un `?piso=` viejo o inventado no debe esconder la mazmorra: se vuelve a pedir sin piso
  if (result.status !== "ok" && floorId) result = await getPlayerDungeon(world, dungeonId, null);
  // Un error de lectura no se disfraza de «no hay nada»: sube al límite de errores de la página
  if (result.status === "failed") throw new Error("No se pudo leer la mazmorra");
  if (result.status === "none") notFound();

  return (
    <PlayerDungeonView
      initial={result.data}
      // Sin piso pedido la base elige el del grupo: si no vino en ese, es que no se lo ve
      initialPartyFloorId={partyFloorOf(result.data) ?? (floorId ? undefined : null)}
      worldSlug={world.slug}
      playthroughId={result.data.playthroughId}
    />
  );
}
