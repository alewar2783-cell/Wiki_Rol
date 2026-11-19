import type { Rng } from "../dice/roll-die";

// Azar con semilla del simulador de combate: misma semilla, misma pelea (reproducible y testeable).

/** mulberry32: un generador pequeño y determinista. Devuelve un decimal en [0, 1), como Math.random. */
export function createRng(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Redondeo al más cercano; el 0,5 sube (8,5 → 9). */
export function roundHalfUp(value: number): number {
  return Math.floor(value + 0.5);
}

/** ¿Ocurre un suceso de esa probabilidad (0 a 1)? Siempre gasta una tirada de azar. */
export function chance(probability: number, rng: Rng): boolean {
  return rng() < probability;
}
