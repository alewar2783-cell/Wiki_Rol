import { describe, expect, it } from "vitest";
import {
  emptyWorkspace,
  readWorkspace,
  rememberSection,
  resizePair,
  restoreSection,
} from "./workspace";

describe("ventanas por apartado", () => {
  it("guarda y restaura lo abierto", () => {
    const state = rememberSection(emptyWorkspace, "people", "/w/x/p/a", ["/w/x/mapas"]);
    expect(restoreSection(state, "people", () => true)).toEqual({
      main: "/w/x/p/a",
      side: ["/w/x/mapas"],
    });
  });

  it("no recupera lo que el servidor ya no deja ver", () => {
    const state = rememberSection(emptyWorkspace, "world", "/w/x/p/oculta", ["/w/x/mapas"]);
    expect(restoreSection(state, "world", (href) => !href.includes("oculta"))).toEqual({
      main: "/w/x/mapas",
      side: [],
    });
    expect(restoreSection(state, "world", () => false)).toBeNull();
  });

  it("sin ventana principal ni laterales no recuerda nada", () => {
    const state = rememberSection(emptyWorkspace, "wiki", "/w/x/p/a", []);
    expect(rememberSection(state, "wiki", null, []).bySection.wiki).toBeUndefined();
  });

  it("lo guardado viejo o roto se lee con valores por defecto", () => {
    const old = readWorkspace(JSON.stringify({ side: [] }));
    expect(old.empty).toBe(false);
    expect(old.bySection).toEqual({});
    expect(readWorkspace(JSON.stringify({ bySection: 5, widths: "x" })).widths).toEqual([]);
  });
});

describe("ancho de ventanas", () => {
  it("reparte entre vecinas sin cambiar el total", () => {
    const next = resizePair([], 0, 0.5, 2);
    expect(next).toEqual([1.5, 0.5]);
  });
  it("respeta el mínimo", () => {
    expect(resizePair([], 0, 0.9, 2)).toEqual([]);
  });
});
