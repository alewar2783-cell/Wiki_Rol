import Link from "next/link";
import { esDungeons } from "@/i18n/dungeons";
import type { Floor } from "@/lib/dungeons/types";

// Las pestañas de pisos: enlaces a `?piso=<id>` (el piso elegido vive en la dirección).
export function FloorTabs({ floors, currentId }: { floors: Floor[]; currentId: string }) {
  return (
    <nav aria-label={esDungeons.floorTabs} className="flex flex-wrap gap-1">
      {floors.map((floor) => {
        const current = floor.id === currentId;
        return (
          <Link
            key={floor.id}
            href={`?piso=${floor.id}`}
            aria-current={current ? "page" : undefined}
            className={`rounded-wiki border px-3 py-1 text-sm ${
              current
                ? "border-wiki-accent bg-wiki-panel font-bold"
                : "border-wiki-border text-wiki-muted hover:text-wiki-text"
            }`}
          >
            {floor.name}
          </Link>
        );
      })}
    </nav>
  );
}
