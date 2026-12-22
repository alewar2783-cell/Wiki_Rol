import { type Beast, calculate } from "@/lib/bestiary/calc";
import { readText } from "@/lib/bestiary/read-text";
import type { Library } from "@/lib/bestiary/types";
import type { Fight } from "@/lib/live-combat/types";
import type { Pin } from "./types";

// De los pines de una sala a los enemigos de una pelea. Puro: no lee ni escribe en la base.

export type EnemyPin = Pick<Pin, "id" | "label" | "quantity" | "playerVisible" | "beast">;

export type RoomEnemy = {
  pinId: string;
  name: string;
  count: number;
  /** null: no está en el bestiario. */
  beast: Beast | null;
  /** La criatura se dedujo de una etiqueta que dice algo más («Guardia de la puerta»). */
  guessed: boolean;
  /** Los jugadores no ven el pin: tampoco tienen que enterarse por la pelea. */
  hidden: boolean;
};

/** Qué criatura es cada enemigo: la elegida en el pin o, si no tiene, la que nombra su etiqueta. */
export function roomEnemies(lib: Library, pins: readonly EnemyPin[], unnamed: string): RoomEnemy[] {
  return pins.map((pin) => {
    const label = pin.label.trim();
    const common = { pinId: pin.id, hidden: !pin.playerVisible };
    // (null también si la criatura elegida ya no existe)
    const chosen = pin.beast && calculate(lib, pin.beast);
    if (chosen) {
      return {
        ...common,
        name: label || chosen.name,
        count: pin.quantity,
        beast: chosen,
        guessed: false,
      };
    }
    const read = label ? readText(lib, label) : null;
    const found = read?.recipe.species ? calculate(lib, read.recipe) : null;
    if (!read || !found) {
      return {
        ...common,
        name: label || unnamed,
        count: pin.quantity,
        beast: null,
        guessed: false,
      };
    }
    // «3 lobos» escrito en la etiqueta, con la cantidad sin tocar
    const written = pin.quantity === 1 && read.count > 1;
    return {
      ...common,
      name: written ? found.name : label,
      count: written ? read.count : pin.quantity,
      beast: found,
      guessed: read.leftovers.length > 0,
    };
  });
}

/** Los pines de los que no queda nadie en pie: cayeron, huyeron o se rindieron todos los que había. */
export function clearedPins(fight: Pick<Fight, "people" | "origin">): string[] {
  return Object.entries(fight.origin?.pins ?? {}).flatMap(([pinId, count]) => {
    const all = fight.people.filter((one) => one.pin === pinId);
    return all.length >= count && all.every((one) => one.status !== "in") ? [pinId] : [];
  });
}
