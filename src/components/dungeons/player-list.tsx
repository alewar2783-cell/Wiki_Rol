import { esDungeons } from "@/i18n/dungeons";
import type { DungeonPlan } from "@/lib/dungeons/plan";
import type { PlayerDungeonSummary } from "@/lib/dungeons/player-types";
import { DungeonCard } from "./dungeon-card";

// La lista de mazmorras que un jugador puede abrir (la recorta la base: solo las que ya tienen algo visible).
// Solo dibuja; los nombres van como texto.
export function PlayerList({
  worldSlug,
  dungeons,
}: {
  worldSlug: string;
  dungeons: (PlayerDungeonSummary & { plan?: DungeonPlan | null })[];
}) {
  if (dungeons.length === 0)
    return <p className="text-wiki-muted">{esDungeons.player.listEmpty}</p>;
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(14.375rem,100%),1fr))] gap-3">
      {dungeons.map((dungeon) => (
        <li key={dungeon.id}>
          <DungeonCard
            name={dungeon.name}
            note={esDungeons.player.seen}
            href={`/w/${worldSlug}/mazmorras/${dungeon.id}`}
            plan={dungeon.plan ?? null}
            label={esDungeons.player.openDungeon(dungeon.name)}
          />
        </li>
      ))}
    </ul>
  );
}
