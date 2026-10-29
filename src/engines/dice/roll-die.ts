// Un dado (F0; F5.1 añade las tiradas completas en roll.ts). Lógica pura: sin React, sin Supabase.
// La aleatoriedad se inyecta (`rng`) para que los tests sean deterministas (CODESTYLE §7).
// DICE-01: cualquier dado de 2 a 1000 caras.

import { MAX_SIDES, MIN_SIDES } from "../formula/parse";

export { MAX_SIDES, MIN_SIDES };

/** Devuelve un número decimal entre 0 (incluido) y 1 (excluido), como Math.random. */
export type Rng = () => number;

export function rollDie(sides: number, rng: Rng = Math.random): number {
  if (!Number.isInteger(sides) || sides < MIN_SIDES || sides > MAX_SIDES) {
    throw new RangeError(
      `Un dado debe tener entre ${MIN_SIDES} y ${MAX_SIDES} caras (recibido: ${sides})`,
    );
  }
  return Math.floor(rng() * sides) + 1;
}
