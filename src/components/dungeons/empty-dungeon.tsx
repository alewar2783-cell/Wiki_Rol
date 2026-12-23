"use client";

import { usePathname, useRouter } from "@/components/panels/panel-context";
import { esDungeons } from "@/i18n/dungeons";
import { DungeonSettings, type DungeonInfo } from "./dungeon-settings";
import { NewFloorForm } from "./floor-settings";

// Una mazmorra sin pisos (por la pantalla no se llega a una, pero no debe ser un callejón sin salida):
// deja agregar el primer piso o borrar la mazmorra.
export function EmptyDungeon({ worldSlug, dungeon }: { worldSlug: string; dungeon: DungeonInfo }) {
  const router = useRouter();
  const pathname = usePathname();
  return (
    <div className="flex max-w-md flex-col gap-6">
      <p className="text-wiki-muted">{esDungeons.noFloors}</p>
      <NewFloorForm
        worldSlug={worldSlug}
        dungeonId={dungeon.id}
        defaultName={esDungeons.floorSettings.defaultName(1)}
        cols={20}
        rows={15}
        onCreated={(floorId) => router.push(floorId ? `${pathname}?piso=${floorId}` : pathname)}
      />
      <DungeonSettings worldSlug={worldSlug} dungeon={dungeon} />
    </div>
  );
}
