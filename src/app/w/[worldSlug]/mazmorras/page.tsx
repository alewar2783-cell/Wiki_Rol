import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DungeonCard } from "@/components/dungeons/dungeon-card";
import { DungeonsHeader } from "@/components/dungeons/new-dungeon-form";
import { PlayerList } from "@/components/dungeons/player-list";
import { InfoIcon } from "@/components/icons/info";
import { es } from "@/i18n/es";
import { esDungeons } from "@/i18n/dungeons";
import { visiblePlan } from "@/lib/dungeons/plan";
import { getPlayerDungeon, listPlayerDungeons } from "@/server/queries/dungeon-player";
import { listDungeonOverviews } from "@/server/queries/dungeons";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext, type WorldContext } from "@/server/queries/worlds";

export const metadata: Metadata = { title: `${esDungeons.title} — ${es.app.name}` };

// Las mazmorras del mundo. El GM ve el editor; un jugador (o el GM en «Ver como…») ve solo las mazmorras donde ya hay
// algo que su partida pueda ver (la lista la recorta la base, nunca esta página).
export default function DungeonsPage(props: PageProps<"/w/[worldSlug]/mazmorras">) {
  return (
    <Suspense fallback={<p className="text-wiki-muted">{es.panel.loading}</p>}>
      <DungeonsContent params={props.params} />
    </Suspense>
  );
}

async function DungeonsContent({ params }: { params: Promise<{ worldSlug: string }> }) {
  const { worldSlug } = await params;
  const world = await getWorldContext(worldSlug);
  if (!world) notFound();
  if (world.myRole !== "gm" || (await getViewAs(world))) return <PlayerDungeons world={world} />;
  const dungeons = await listDungeonOverviews(world.id, world.currentPlaythrough?.id ?? null);

  return (
    <div className="flex flex-col gap-3.5">
      <DungeonsHeader worldSlug={world.slug} />
      {dungeons.length === 0 ? (
        <p className="text-wiki-muted">{esDungeons.empty}</p>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(14.375rem,100%),1fr))] gap-3">
          {dungeons.map((dungeon) => (
            <li key={dungeon.id}>
              <DungeonCard
                name={dungeon.name}
                note={[
                  esDungeons.floorsCount(dungeon.floors),
                  esDungeons.roomsCount(dungeon.rooms),
                  ...(dungeon.revealed === null
                    ? []
                    : [esDungeons.revealedCount(dungeon.revealed, dungeon.rooms)]),
                ].join(" · ")}
                href={`/w/${world.slug}/mazmorras/${dungeon.id}`}
                plan={dungeon.plan}
              />
            </li>
          ))}
        </ul>
      )}
      <p className="border-wiki-glass-line bg-wiki-glass flex items-start gap-2.5 rounded-[12px] border px-3 py-2.5 text-[13.5px]">
        <InfoIcon size={18} className="text-wiki-muted shrink-0" />
        {esDungeons.playersNotice}
      </p>
    </div>
  );
}

async function PlayerDungeons({ world }: { world: WorldContext }) {
  const result = await listPlayerDungeons(world);
  // Un error de lectura no se disfraza de «no hay mazmorras»: sube al límite de errores de la página
  if (result.status === "failed") throw new Error("No se pudieron leer las mazmorras");
  // El plano sale de la misma lectura recortada que la pantalla de la mazmorra; si falla, la tarjeta va sin dibujo
  const dungeons = await Promise.all(
    (result.status === "ok" ? result.data : []).map(async (one) => {
      const floor = await getPlayerDungeon(world, one.id);
      return { ...one, plan: floor.status === "ok" ? visiblePlan(floor.data) : null };
    }),
  );

  return (
    <div className="flex flex-col gap-3.5">
      <h1 className="font-display text-wiki-title text-[34px] leading-[1.1] font-bold">
        {esDungeons.title}
      </h1>
      <PlayerList worldSlug={world.slug} dungeons={dungeons} />
    </div>
  );
}
