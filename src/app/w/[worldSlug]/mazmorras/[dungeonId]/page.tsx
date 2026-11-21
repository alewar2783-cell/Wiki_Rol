import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EmptyDungeon } from "@/components/dungeons/empty-dungeon";
import { DungeonScreen } from "@/components/dungeons/dungeon-screen";
import { FloorTabs } from "@/components/dungeons/floor-tabs";
import { es } from "@/i18n/es";
import type { PlayInfo } from "@/lib/dungeons/play-types";
import { pageHref } from "@/lib/page-path";
import { getPlaythroughRoster, getPlayContext, getPlayState } from "@/server/queries/dungeon-play";
import { getDungeon, getFloorContent } from "@/server/queries/dungeons";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";

export const metadata: Metadata = { title: `${es.dungeons.title} — ${es.app.name}` };

// Una mazmorra del mundo. Solo el GM la ve (y no en «Ver como…»); si no existe, es una página que no existe.
// `?piso=<id>` elige el piso; uno desconocido cae en el primero.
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
  if (!world || world.myRole !== "gm" || (await getViewAs(world))) notFound();
  const dungeon = await getDungeon(world.id, dungeonId);
  if (!dungeon) notFound();

  const wanted = typeof query.piso === "string" ? query.piso : null;
  const floor = dungeon.floors.find((one) => one.id === wanted) ?? dungeon.floors[0];
  const content = floor ? await getFloorContent(world.id, floor.id) : null;
  // «Dirigir»: el estado de la partida en curso (sin partida en curso, la pantalla solo avisa)
  const playContext = await getPlayContext(world);
  // y, para ponerles ficha, los jugadores de esa partida (solo se piden acá: la página ya es solo del GM)
  const [state, roster] =
    playContext.reason === null
      ? await Promise.all([
          getPlayState(world.id, dungeon.id, playContext.playthroughId),
          getPlaythroughRoster(world.id, playContext.playthroughId),
        ])
      : [null, null];
  const play: PlayInfo =
    playContext.reason === null && state && roster
      ? { playthroughName: playContext.playthroughName, state, roster }
      : null;

  return (
    <div className="flex flex-col gap-3">
      <header className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h1 className="text-2xl font-bold break-words">{dungeon.name}</h1>
        {dungeon.page && (
          <Link
            href={pageHref(world.slug, dungeon.page.id, dungeon.page.title)}
            data-mention-id={dungeon.page.id}
            className="text-wiki-link text-sm hover:underline"
          >
            {es.dungeons.pageLink(dungeon.page.title)}
          </Link>
        )}
      </header>
      {dungeon.description && (
        <p className="text-wiki-muted text-sm whitespace-pre-wrap">{dungeon.description}</p>
      )}
      {floor && content ? (
        <>
          <FloorTabs floors={dungeon.floors} currentId={floor.id} />
          <DungeonScreen
            dungeon={{
              id: dungeon.id,
              name: dungeon.name,
              description: dungeon.description,
              page: dungeon.page,
            }}
            floors={dungeon.floors}
            floor={floor}
            content={content}
            worldSlug={world.slug}
            play={play}
          />
        </>
      ) : (
        <EmptyDungeon
          worldSlug={world.slug}
          dungeon={{
            id: dungeon.id,
            name: dungeon.name,
            description: dungeon.description,
            page: dungeon.page,
          }}
        />
      )}
    </div>
  );
}
