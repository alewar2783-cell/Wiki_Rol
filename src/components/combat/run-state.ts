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

/** Avanza una pelea acumulando sus eventos. */
export type Stepper = { once: () => StepState; toEnd: () => StepState };

/**
 * Envuelve la pelea (que tiene estado propio) para avanzarla desde los clics. Los eventos viven acá, no en un
 * updater de React: así StrictMode (que repite los updaters) no puede resolver una acción de más.
 */
export function createStepper(fight: Fight): Stepper {
  const events: CombatEvent[] = [];
  const snapshot = (): StepState => ({ events: [...events], done: fight.done });
  return {
    once: () => {
      if (!fight.done) events.push(...fight.next());
      return snapshot();
    },
    toEnd: () => {
      while (!fight.done) events.push(...fight.next());
      return snapshot();
    },
  };
}

/** Una semilla nueva para reproducir la pelea (entero de 32 bits sin signo). */
export function newSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0] as number;
}
