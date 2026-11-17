// Números pseudoaleatorios con semilla, compartidos por el generador de pisos y el de contenido de salas.
// Todo es puro: la misma semilla da siempre la misma secuencia (nada usa Math.random).

/** mulberry32: generador de números pseudoaleatorios chico y determinista. Devuelve valores en [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Entero en [min, max], ambos incluidos. */
export function randInt(rand: () => number, min: number, max: number): number {
  return min + Math.floor(rand() * (max - min + 1));
}

/** `true` con probabilidad `p` (de 0 a 1). */
export function chance(rand: () => number, p: number): boolean {
  return rand() < p;
}

/** Un elemento al azar de una lista que no está vacía. */
export function pick<T>(rand: () => number, list: readonly T[]): T {
  return list[Math.floor(rand() * list.length)] as T;
}

/** Hasta `count` elementos distintos de la lista, en orden al azar (si la lista es más corta, salen todos). */
export function pickMany<T>(rand: () => number, list: readonly T[], count: number): T[] {
  const rest = [...list];
  const out: T[] = [];
  while (out.length < count && rest.length > 0) {
    out.push(...rest.splice(Math.floor(rand() * rest.length), 1));
  }
  return out;
}

/** Elige un valor según su peso; un peso 0 no sale nunca. */
export function weighted<T>(rand: () => number, entries: readonly (readonly [T, number])[]): T {
  const total = entries.reduce((sum, [, weight]) => sum + weight, 0);
  let roll = rand() * total;
  for (const [value, weight] of entries) {
    if (weight <= 0) continue;
    if (roll < weight) return value;
    roll -= weight;
  }
  // (solo por redondeo: el último con peso)
  return (entries.filter(([, weight]) => weight > 0).at(-1) ?? entries[0])![0];
}
