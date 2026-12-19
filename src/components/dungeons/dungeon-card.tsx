import { CastleTurretIcon } from "@/components/icons/castle-turret";
import Link from "next/link";
import { es } from "@/i18n/es";
import type { DungeonSummary } from "@/lib/dungeons/types";

// Una tarjeta de la lista de mazmorras: nombre y cuántos pisos y salas tiene. Solo dibuja.
export function DungeonCard({ dungeon, href }: { dungeon: DungeonSummary; href: string }) {
  return (
    <Link
      href={href}
      className="border-wiki-border bg-wiki-panel rounded-wiki hover:border-wiki-accent flex flex-col gap-1 border p-4"
    >
      <span className="flex items-center gap-2 font-bold break-words">
        <CastleTurretIcon size={16} className="text-wiki-accent shrink-0" aria-hidden />{" "}
        {dungeon.name}
      </span>
      <span className="text-wiki-muted text-sm">
        {es.dungeons.floorsCount(dungeon.floors)} · {es.dungeons.roomsCount(dungeon.rooms)}
      </span>
    </Link>
  );
}
