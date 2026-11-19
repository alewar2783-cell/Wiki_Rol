import type { CombatantStatus, CombatEvent } from "@/engines/combat/events";
import type { Fight } from "@/engines/combat/system";
import type { Combatant } from "@/engines/combat/types";

// Lo que la pantalla necesita de una pelea en curso. Todo puro: el motor no expone estado a medias, así que
// el HP y el estado «al momento» salen de los eventos acumulados.

export type LiveState = {
  hp: Record<string, number>;
  status: Record<string, CombatantStatus>;
};

/** El HP y el estado de cada combatiente después de los eventos dados (arrancan como en el armado). */
export function liveState(combatants: Combatant[], events: CombatEvent[]): LiveState {
  const hp: Record<string, number> = {};
  const status: Record<string, CombatantStatus> = {};
  for (const c of combatants) {
    hp[c.id] = c.hp;
    status[c.id] = "active";
  }
  for (const event of events) {
    switch (event.type) {
      case "start":
        for (const id of event.down) status[id] = "down";
        break;
      case "damage":
        hp[event.target] = event.hpAfter;
        break;
      case "down":
        status[event.combatant] = "down";
        break;
      case "flee":
        if (event.success) status[event.combatant] = "fled";
        break;
      case "surrender":
        status[event.combatant] = "surrendered";
        break;
    }
  }
  return { hp, status };
}

/** Los eventos acumulados de un paso a paso y si la pelea ya terminó. */
export type StepState = { events: CombatEvent[]; done: boolean };

export const initialStep: StepState = { events: [], done: false };

/** Una acción más: suma los eventos de `next()`. Con la pelea terminada no hace nada. */
export function stepOnce(fight: Fight, state: StepState): StepState {
  if (state.done || fight.done) return { events: state.events, done: true };
  const batch = fight.next();
  return { events: [...state.events, ...batch], done: fight.done };
}

/** Hasta el final, en un solo estado nuevo (así el registro se calcula una vez por clic). */
export function stepToEnd(fight: Fight, state: StepState): StepState {
  const events = [...state.events];
  while (!fight.done) events.push(...fight.next());
  return { events, done: true };
}

/** Una semilla nueva para reproducir la pelea (entero de 32 bits sin signo). */
export function newSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0] as number;
}
