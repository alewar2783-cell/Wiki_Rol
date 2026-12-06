import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DungeonCard } from "@/components/dungeons/dungeon-card";
import { NewDungeonForm } from "@/components/dungeons/new-dungeon-form";
import { PlayerList } from "@/components/dungeons/player-list";
import { es } from "@/i18n/es";
import { listPlayerDungeons } from "@/server/queries/dungeon-player";
import { listDungeons } from "@/server/queries/dungeons";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext, type WorldContext } from "@/server/queries/worlds";

export const metadata: Metadata = { title: `${es.dungeons.title} — ${es.app.name}` };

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
  const dungeons = await listDungeons(world.id);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">{es.dungeons.title}</h1>
      <NewDungeonForm worldSlug={world.slug} />
      {dungeons.length === 0 ? (
        <p className="text-wiki-muted">{es.dungeons.empty}</p>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-4">
          {dungeons.map((dungeon) => (
            <li key={dungeon.id}>
              <DungeonCard dungeon={dungeon} href={`/w/${world.slug}/mazmorras/${dungeon.id}`} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

async function PlayerDungeons({ world }: { world: WorldContext }) {
  const result = await listPlayerDungeons(world);
  // Un error de lectura no se disfraza de «no hay mazmorras»: sube al límite de errores de la página
  if (result.status === "failed") throw new Error("No se pudieron leer las mazmorras");
  const dungeons = result.status === "ok" ? result.data : [];

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">{es.dungeons.title}</h1>
      <PlayerList worldSlug={world.slug} dungeons={dungeons} />
    </div>
  );
}
