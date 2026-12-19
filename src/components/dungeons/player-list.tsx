import { CastleTurretIcon } from "@/components/icons/castle-turret";
import Link from "next/link";
import { es } from "@/i18n/es";
import type { PlayerDungeonSummary } from "@/lib/dungeons/player-types";

// La lista de mazmorras que un jugador puede abrir (la recorta la base: solo las que ya tienen algo visible).
// Solo dibuja; los nombres van como texto.
export function PlayerList({
  worldSlug,
  dungeons,
}: {
  worldSlug: string;
  dungeons: PlayerDungeonSummary[];
}) {
  if (dungeons.length === 0)
    return <p className="text-wiki-muted">{es.dungeons.player.listEmpty}</p>;
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-4">
      {dungeons.map((dungeon) => (
        <li key={dungeon.id}>
          <Link
            href={`/w/${worldSlug}/mazmorras/${dungeon.id}`}
            aria-label={es.dungeons.player.openDungeon(dungeon.name)}
            className="border-wiki-border bg-wiki-panel rounded-wiki hover:border-wiki-accent flex items-center gap-2 border p-4 font-bold break-words"
          >
            <CastleTurretIcon size={16} className="text-wiki-accent shrink-0" aria-hidden />
            {dungeon.name}
          </Link>
        </li>
      ))}
    </ul>
  );
}
