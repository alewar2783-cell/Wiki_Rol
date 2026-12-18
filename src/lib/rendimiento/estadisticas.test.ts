import { describe, expect, it } from "vitest";
// @ts-expect-error módulo .mjs sin tipos
import { resumir } from "../../../scripts/rendimiento/estadisticas.mjs";

describe("resumir", () => {
  it("[1..20] da p50 = 10, p95 = 19, max = 20, n = 20", () => {
    const ms = Array.from({ length: 20 }, (_, i) => i + 1);
    expect(resumir(ms)).toEqual({ n: 20, p50: 10, p95: 19, max: 20 });
  });
  it("no depende del orden de entrada ni lo modifica", () => {
    const ms = [5, 1, 3];
    expect(resumir(ms)).toEqual({ n: 3, p50: 3, p95: 5, max: 5 });
    expect(ms).toEqual([5, 1, 3]);
  });
  it("un solo elemento da p50 = p95 = max", () => {
    expect(resumir([7])).toEqual({ n: 1, p50: 7, p95: 7, max: 7 });
  });
  it("un arreglo vacío lanza", () => {
    expect(() => resumir([])).toThrow();
  });
});
