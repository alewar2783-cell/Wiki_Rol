import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DungeonCard } from "@/components/dungeons/dungeon-card";
import { NewDungeonForm } from "@/components/dungeons/new-dungeon-form";
import { es } from "@/i18n/es";
import { listDungeons } from "@/server/queries/dungeons";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";

export const metadata: Metadata = { title: `${es.dungeons.title} — ${es.app.name}` };

// Las mazmorras del mundo. Solo el GM las ve (y no en «Ver como…»): para cualquier otra persona es una página que no existe.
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
  if (!world || world.myRole !== "gm" || (await getViewAs(world))) notFound();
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
