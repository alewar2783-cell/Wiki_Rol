import type { PlayerDungeon } from "@/lib/dungeons/player-types";

// STUB de la Tarea 2: la Tarea 3 lo reemplaza por la vista de jugador real (con el hook en vivo).
export function PlayerDungeonView({
  initial,
}: {
  initial: PlayerDungeon;
  worldSlug: string;
  playthroughId: string;
}) {
  return <h2>{initial.dungeon.name}</h2>;
}
