import { DiceFiveIcon } from "@/components/icons/dice-five";
import { esDungeons } from "@/i18n/dungeons";
import type { Floor } from "@/lib/dungeons/types";
import { DungeonSettings, type DungeonInfo } from "./dungeon-settings";
import { FloorSettings } from "./floor-settings";
import { GenerateDialog } from "./generate-dialog";

type Props = {
  worldSlug: string;
  dungeon: DungeonInfo;
  floors: Floor[];
  floor: Floor;
  roomCount: number;
  generating: boolean;
  onGenerating: (value: boolean) => void;
  /** Se generó el piso: lo que la pantalla tenía elegido ya no existe. */
  onGenerated: (floorId: string) => void;
};

// Lo que el modo edición suma al final del panel: generar el piso y los ajustes del piso y de la mazmorra.
export function EditExtras({
  worldSlug,
  dungeon,
  floors,
  floor,
  roomCount,
  generating,
  onGenerating,
  onGenerated,
}: Props) {
  return (
    <>
      {generating ? (
        <GenerateDialog
          key={floor.id}
          worldSlug={worldSlug}
          floorId={floor.id}
          floorIsEmpty={roomCount === 0}
          onClose={() => onGenerating(false)}
          onGenerated={onGenerated}
        />
      ) : (
        <button
          type="button"
          data-generate-open=""
          onClick={() => onGenerating(true)}
          className="border-wiki-border bg-wiki-bg hover:bg-wiki-canvas rounded-wiki inline-flex items-center gap-1 self-start border px-2 py-1 text-sm"
        >
          <DiceFiveIcon size={14} aria-hidden /> {esDungeons.generate.open}
        </button>
      )}
      <details open className="flex flex-col gap-3">
        <summary className="cursor-pointer font-bold">{esDungeons.floorSettings.title}</summary>
        <FloorSettings
          worldSlug={worldSlug}
          dungeonId={dungeon.id}
          floors={floors}
          floor={floor}
          roomCount={roomCount}
        />
      </details>
      <details className="flex flex-col gap-3">
        <summary className="cursor-pointer font-bold">{esDungeons.dungeonSettings.title}</summary>
        <DungeonSettings worldSlug={worldSlug} dungeon={dungeon} />
      </details>
    </>
  );
}
