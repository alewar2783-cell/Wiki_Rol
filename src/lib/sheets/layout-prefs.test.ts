import { describe, expect, it } from "vitest";
import {
  DEFAULT_LAYOUT,
  isCompact,
  isFolded,
  layoutStorageKey,
  readLayout,
  toggleCompact,
  toggleFold,
  toggleSide,
} from "./layout-prefs";

describe("readLayout", () => {
  it("usa lo de siempre si lo guardado no se entiende", () => {
    expect(readLayout(null)).toEqual(DEFAULT_LAYOUT);
    expect(readLayout("{roto")).toEqual(DEFAULT_LAYOUT);
    expect(readLayout('{"folded":3,"sideCollapsed":true}')).toEqual(DEFAULT_LAYOUT);
  });

  it("lee lo guardado", () => {
    const saved = { folded: ["a"], sideCollapsed: true, compact: ["objetos"] };
    expect(readLayout(JSON.stringify(saved))).toEqual(saved);
  });
});

describe("toggleFold y toggleSide", () => {
  it("pliega y vuelve a abrir una tarjeta sin tocar las demás", () => {
    const folded = toggleFold({ folded: ["b"], sideCollapsed: false, compact: [] }, "a");
    expect(isFolded(folded, "a")).toBe(true);
    expect(isFolded(folded, "b")).toBe(true);
    expect(toggleFold(folded, "a").folded).toEqual(["b"]);
  });

  it("contrae y abre la barra", () => {
    expect(toggleSide(DEFAULT_LAYOUT).sideCollapsed).toBe(true);
  });

  it("lee lo viejo sin lista compacta y alterna el modo compacto", () => {
    const old = readLayout('{"folded":[],"sideCollapsed":false}');
    expect(old.compact).toEqual([]);
    const on = toggleCompact(old, "objetos");
    expect(isCompact(on, "objetos")).toBe(true);
    expect(isCompact(toggleCompact(on, "objetos"), "objetos")).toBe(false);
  });

  it("guarda por ficha", () => {
    expect(layoutStorageKey("x")).not.toBe(layoutStorageKey("y"));
  });
});
