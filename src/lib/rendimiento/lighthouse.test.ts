import { describe, expect, it } from "vitest";
import {
  extraerMetricas,
  mediana,
  medianaMetricas,
  cabecerasCookies,
} from "../../../scripts/rendimiento/lighthouse.mjs";

const informe = (interactive: number | null, extra = {}) => ({
  categories: { performance: { score: 0.5 } },
  audits: {
    interactive: { numericValue: interactive },
    "largest-contentful-paint": { numericValue: 3000 },
    "total-blocking-time": { numericValue: 400 },
    "network-requests": {
      details: {
        items: [
          { resourceType: "Script", transferSize: 1000 },
          { resourceType: "Script", transferSize: 500 },
          { resourceType: "Stylesheet", transferSize: 9999 },
        ],
      },
    },
  },
  ...extra,
});

describe("mediana", () => {
  it("impar, par y desordenado", () => {
    expect(mediana([3, 1, 2])).toBe(2);
    expect(mediana([4, 1, 3, 2])).toBe(2.5);
  });
  it("vacío lanza", () => {
    expect(() => mediana([])).toThrow();
  });
});

describe("extraerMetricas", () => {
  it("saca las métricas, el puntaje en 0-100 y los bytes de JS", () => {
    expect(extraerMetricas(informe(5000))).toEqual({
      interactive: 5000,
      lcp: 3000,
      tbt: 400,
      puntaje: 50,
      bytesJs: 1500,
    });
  });
  it("interactive null lanza (la corrida no sirve)", () => {
    expect(() => extraerMetricas(informe(null))).toThrow(/interactive/);
  });
});

describe("medianaMetricas", () => {
  it("mediana campo por campo", () => {
    const r = medianaMetricas([
      { interactive: 1, lcp: 10, tbt: 5, puntaje: 40, bytesJs: 100 },
      { interactive: 3, lcp: 30, tbt: 7, puntaje: 60, bytesJs: 100 },
      { interactive: 2, lcp: 20, tbt: 6, puntaje: 50, bytesJs: 100 },
    ]);
    expect(r).toEqual({ interactive: 2, lcp: 20, tbt: 6, puntaje: 50, bytesJs: 100 });
  });
});

describe("cabecerasCookies", () => {
  it("arma el header Cookie", () => {
    expect(
      cabecerasCookies([
        { name: "a", value: "1" },
        { name: "b", value: "2" },
      ]),
    ).toEqual({ Cookie: "a=1; b=2" });
  });
});
