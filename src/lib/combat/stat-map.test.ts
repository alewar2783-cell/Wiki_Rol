import { describe, expect, test } from "vitest";
import { effectiveStatMap, ROLLEANDOU_DEFAULT_MAP } from "./stat-map";

describe("effectiveStatMap", () => {
  test("lo guardado va encima del de fábrica", () => {
    const map = effectiveStatMap({ v: "rapidez" });
    expect(map.v).toBe("rapidez");
    expect(map.dmg).toBe("dano");
  });

  test("sin nada guardado es el de fábrica", () => {
    expect(effectiveStatMap({})).toEqual(ROLLEANDOU_DEFAULT_MAP);
  });
});
