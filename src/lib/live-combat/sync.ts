import { changeHp } from "./fight";
import { type PlayerView, playerView, sheetNumbers } from "./player-view";
import type { Fight } from "./types";

// Lo que sale de la pelea hacia los jugadores y sus fichas, y lo que vuelve desde la ficha.

export type PlayerUpdate = {
  participation: string;
  /** null: para ese jugador no cambió nada. */
  view: PlayerView | null;
  resources: Record<string, number>;
};

/** Lo que recibe cada jugador con este guardado, y los números de su ficha (los que él ya puede ver). */
export const playerUpdates = (f: Fight, keys: { hp: string; mana: string }): PlayerUpdate[] =>
  f.people.flatMap((c) => {
    if (!c.pj) return [];
    const { hp, mana } = sheetNumbers(f, c);
    return [
      {
        participation: c.pj,
        view: playerView(f, c.pj),
        resources: {
          ...(c.sheetHp ? { [keys.hp]: hp } : {}),
          ...(c.manaMax > 0 ? { [keys.mana]: mana } : {}),
        },
      },
    ];
  });

type Bar = { now: number; cap: number | null };
/**
 * Alguien cambió la vida o el maná desde la ficha (y no desde la pelea): se lleva la diferencia a la pelea. Devuelve si
 * hubo algún cambio.
 */
export function takeFromSheets(
  f: Fight,
  numbers: Record<string, { hp?: Bar; mana?: Bar }>,
): boolean {
  let changed = false;
  for (const c of f.people) {
    const sheet = c.pj ? numbers[c.pj] : undefined;
    if (!sheet) continue;
    const shown = sheetNumbers(f, c);
    const gap = (bar: Bar | undefined, own: number) =>
      bar ? bar.now - (bar.cap === null ? own : Math.min(own, bar.cap)) : 0;
    const hp = c.sheetHp ? gap(sheet.hp, shown.hp) : 0;
    const before = c.hp;
    if (hp !== 0) {
      changeHp(f, [c.id], hp);
      if (c.hp > 0 && c.status === "out") c.status = "in";
    }
    const mana = c.manaMax > 0 ? gap(sheet.mana, shown.mana) : 0;
    const next = Math.max(0, Math.min(c.manaMax, c.mana + mana));
    if (c.hp !== before || next !== c.mana) changed = true;
    c.mana = next;
  }
  return changed;
}
