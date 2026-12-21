import { describe, expect, it } from "vitest";
import { DEFAULT_GRAPH_PREFS, readGraphPrefs } from "./view-prefs";

describe("readGraphPrefs", () => {
  it("sin nada guardado, o roto, queda de fábrica", () => {
    for (const raw of [null, "{", "null", "7", '{"forces":3}'])
      expect(readGraphPrefs(raw)).toEqual(DEFAULT_GRAPH_PREFS);
  });
  it("respeta lo guardado y encierra las fuerzas en su rango", () => {
    const prefs = readGraphPrefs(
      JSON.stringify({ images: false, forces: { repulsion: 99, length: "x", gravity: 0.5 } }),
    );
    expect(prefs.images).toBe(false);
    expect(prefs.physics).toBe(true);
    expect(prefs.forces).toEqual({ ...DEFAULT_GRAPH_PREFS.forces, repulsion: 3, gravity: 0.5 });
  });
});
