import { describe, expect, it } from "vitest";
import {
  DEFAULT_LAYOUT,
  isCompact,
  isFolded,
  layoutStorageKey,
  MAX_FOLDED,
  setFolds,
  parseShortcuts,
  readLayout,
  setShortcuts,
  shortcutsOf,
  shortcutText,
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
    const saved = {
      folded: ["a"],
      sideCollapsed: true,
      compact: ["objetos"],
      shortcuts: { vida: [-5, 5] },
    };
    expect(readLayout(JSON.stringify(saved))).toEqual(saved);
  });
});

describe("el tope de lo guardado", () => {
  it("se recorta en vez de borrar todo", () => {
    const folded = Array.from({ length: MAX_FOLDED + 5 }, (_, index) => `k${index}`);
    const prefs = readLayout(
      JSON.stringify({ folded: [...folded, 3, "x".repeat(90)], sideCollapsed: true }),
    );
    expect(prefs.sideCollapsed).toBe(true);
    expect(prefs.folded).toHaveLength(MAX_FOLDED);
    expect(prefs.folded.at(-1)).toBe(`k${MAX_FOLDED + 4}`);
    expect(toggleFold(prefs, "nueva").folded).toHaveLength(MAX_FOLDED);
  });

  it("pone y saca varias claves de una vez", () => {
    const on = setFolds({ ...DEFAULT_LAYOUT, folded: ["a", "z"] }, ["a", "b"], true);
    expect(on.folded).toEqual(["z", "a", "b"]);
    expect(setFolds(on, ["a", "b"], false).folded).toEqual(["z"]);
  });

  it("las habilidades arrancan como tarjetas", () => {
    expect(isCompact(DEFAULT_LAYOUT, "abilities-list")).toBe(false);
  });
});

describe("toggleFold y toggleSide", () => {
  it("pliega y vuelve a abrir una tarjeta sin tocar las demás", () => {
    const folded = toggleFold({ ...DEFAULT_LAYOUT, folded: ["b"] }, "a");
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

describe("atajos de los recursos", () => {
  it("usa −50, −10, +10, +50 hasta que el jugador arma los suyos", () => {
    expect(shortcutsOf(DEFAULT_LAYOUT, "vida")).toEqual([-50, -10, 10, 50]);
    const own = setShortcuts(DEFAULT_LAYOUT, "vida", [-3, 3]);
    expect(shortcutsOf(own, "vida")).toEqual([-3, 3]);
    expect(shortcutsOf(own, "mana")).toEqual([-50, -10, 10, 50]);
  });

  it("entiende lo que se escribe, con el signo menos tipográfico", () => {
    expect(parseShortcuts("−50, -10, +10 50")).toEqual([-50, -10, 10, 50]);
    expect(parseShortcuts("")).toBeNull();
    expect(parseShortcuts("10, cinco")).toBeNull();
    expect(parseShortcuts("0")).toBeNull();
    expect(parseShortcuts("1,2,3,4,5,6,7,8,9")).toBeNull();
  });

  it("escribe cada atajo con su signo", () => {
    expect(shortcutText(-10)).toBe("−10");
    expect(shortcutText(50)).toBe("+50");
  });

  it("lee lo viejo sin atajos", () => {
    expect(readLayout('{"folded":[],"sideCollapsed":false}').shortcuts).toEqual({});
  });
});
