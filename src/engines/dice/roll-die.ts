// Motor de dados (versión mínima de F0). Lógica pura: sin React, sin Supabase.
// La aleatoriedad se inyecta (`rng`) para que los tests sean deterministas (CODESTYLE §7).
// DICE-01: cualquier dado de 2 a 1000 caras.

export const MIN_SIDES = 2;
export const MAX_SIDES = 1000;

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
