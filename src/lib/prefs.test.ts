import { describe, expect, it } from "vitest";
import { defaultPrefs, readPrefs } from "./prefs";

describe("preferencias", () => {
  it("lee valores válidos", () => {
    expect(readPrefs(JSON.stringify({ font: 115, ui: 90 }))).toEqual({ font: 115, ui: 90 });
  });
  it("lo inválido vuelve al valor normal", () => {
    expect(readPrefs(JSON.stringify({ font: 500, ui: "x" }))).toEqual(defaultPrefs);
    expect(readPrefs("no es json")).toEqual(defaultPrefs);
    expect(readPrefs(null)).toEqual(defaultPrefs);
  });
});
