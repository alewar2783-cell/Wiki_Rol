import Link from "next/link";
import type { PlayerDungeonSummary } from "@/lib/dungeons/player-types";

// STUB de la Tarea 2: la Tarea 3 lo reemplaza por la lista real de mazmorras visibles.
export function PlayerList({
  worldSlug,
  dungeons,
}: {
  worldSlug: string;
  dungeons: PlayerDungeonSummary[];
}) {
  return (
    <ul>
      {dungeons.map((dungeon) => (
        <li key={dungeon.id}>
          <Link href={`/w/${worldSlug}/mazmorras/${dungeon.id}`}>{dungeon.name}</Link>
        </li>
      ))}
    </ul>
  );
}
