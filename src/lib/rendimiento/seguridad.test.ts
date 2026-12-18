import { describe, expect, it } from "vitest";
// @ts-expect-error módulo .mjs sin tipos
import { assertEsEntornoAparte } from "../../../scripts/rendimiento/seguridad.mjs";

describe("assertEsEntornoAparte", () => {
  it("rechaza el puerto 54321 (base del usuario)", () => {
    expect(() =>
      assertEsEntornoAparte({ apiUrl: "http://127.0.0.1:54321", projectId: "wiki-rol-perf" }),
    ).toThrow(/54321/);
  });
  it("rechaza el puerto 54322", () => {
    expect(() =>
      assertEsEntornoAparte({ apiUrl: "http://127.0.0.1:54322", projectId: "wiki-rol-perf" }),
    ).toThrow(/54322/);
  });
  it("rechaza otro project_id", () => {
    expect(() =>
      assertEsEntornoAparte({ apiUrl: "http://127.0.0.1:55321", projectId: "wiki-rol" }),
    ).toThrow(/wiki-rol-perf/);
  });
  it("acepta el entorno aparte", () => {
    expect(() =>
      assertEsEntornoAparte({ apiUrl: "http://127.0.0.1:55321", projectId: "wiki-rol-perf" }),
    ).not.toThrow();
  });
});
