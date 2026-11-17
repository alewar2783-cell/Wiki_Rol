import { describe, expect, it } from "vitest";
import { generateFloor } from "./generator";
import { chance, mulberry32, pick, pickMany, randInt, weighted } from "./prng";

// Huella simple (FNV-1a) de un piso generado: vigila que mover el generador de números no cambie los pisos.
function fingerprint(value: unknown): string {
  const text = JSON.stringify(value);
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16);
}

describe("generateFloor no cambia al mover mulberry32 a prng.ts", () => {
  it("da exactamente los mismos pisos que antes para semillas conocidas", () => {
    const inputs = [
      { cols: 30, rows: 20, roomCount: 8, seed: 42 },
      { cols: 20, rows: 15, roomCount: 5, seed: 7 },
      { cols: 60, rows: 60, roomCount: 30, seed: 2147483647 },
    ];
    expect(inputs.map((input) => fingerprint(generateFloor(input)))).toEqual([
      "44768906",
      "86e24010",
      "3120822",
    ]);
  });
});

describe("mulberry32", () => {
  it("misma semilla, misma secuencia", () => {
    const a = mulberry32(123);
    const b = mulberry32(123);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });

  it("semillas distintas, secuencias distintas", () => {
    expect(mulberry32(1)()).not.toBe(mulberry32(2)());
  });

  it("siempre devuelve un número en [0, 1)", () => {
    const rand = mulberry32(99);
    for (let i = 0; i < 1000; i++) {
      const value = rand();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});

describe("ayudas del generador", () => {
  it("randInt incluye los dos extremos y nada más", () => {
    const rand = mulberry32(5);
    const seen = new Set<number>();
    for (let i = 0; i < 500; i++) seen.add(randInt(rand, 2, 5));
    expect([...seen].sort()).toEqual([2, 3, 4, 5]);
  });

  it("pick elige un elemento de la lista", () => {
    const rand = mulberry32(5);
    const list = ["a", "b", "c"] as const;
    for (let i = 0; i < 50; i++) expect(list).toContain(pick(rand, list));
  });

  it("pickMany no repite y no se pasa del largo de la lista", () => {
    const rand = mulberry32(8);
    const list = [1, 2, 3, 4, 5];
    for (let i = 0; i < 50; i++) {
      const got = pickMany(rand, list, 3);
      expect(got).toHaveLength(3);
      expect(new Set(got).size).toBe(3);
    }
    expect(pickMany(rand, list, 99)).toHaveLength(5);
    expect(pickMany(rand, list, 0)).toEqual([]);
  });

  it("weighted respeta los pesos: un peso 0 nunca sale", () => {
    const rand = mulberry32(3);
    const entries = [
      ["nunca", 0],
      ["siempre", 1],
    ] as const;
    for (let i = 0; i < 200; i++) expect(weighted(rand, entries)).toBe("siempre");
  });

  it("weighted reparte según el peso", () => {
    const rand = mulberry32(3);
    const entries = [
      ["a", 3],
      ["b", 1],
    ] as const;
    let a = 0;
    for (let i = 0; i < 4000; i++) if (weighted(rand, entries) === "a") a++;
    expect(a / 4000).toBeGreaterThan(0.7);
    expect(a / 4000).toBeLessThan(0.8);
  });

  it("chance(0) nunca y chance(1) siempre", () => {
    const rand = mulberry32(3);
    for (let i = 0; i < 100; i++) {
      expect(chance(rand, 0)).toBe(false);
      expect(chance(rand, 1)).toBe(true);
    }
  });
});
