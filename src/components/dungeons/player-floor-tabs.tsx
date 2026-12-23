import { esDungeons } from "@/i18n/dungeons";
import type { PlayerFloor } from "@/lib/dungeons/player-types";

// Las pestañas de pisos de la vista de jugadores: botones (el piso vive en el estado, no en la dirección, porque el
// jugador solo ve los pisos que el servidor le entregó). Con un solo piso no se dibujan. Mismo aspecto que `FloorTabs`.
export function PlayerFloorTabs({
  floors,
  currentId,
  onSelect,
}: {
  floors: PlayerFloor[];
  currentId: string;
  onSelect: (floorId: string) => void;
}) {
  if (floors.length < 2) return null;
  return (
    <nav aria-label={esDungeons.floorTabs} className="flex flex-wrap gap-1">
      {floors.map((floor) => {
        const current = floor.id === currentId;
        return (
          <button
            key={floor.id}
            type="button"
            onClick={() => onSelect(floor.id)}
            aria-current={current ? "page" : undefined}
            className={`rounded-wiki border px-3 py-1 text-sm ${
              current
                ? "border-wiki-accent bg-wiki-panel font-bold"
                : "border-wiki-border text-wiki-muted hover:text-wiki-text"
            }`}
          >
            {floor.name}
          </button>
        );
      })}
    </nav>
  );
}
