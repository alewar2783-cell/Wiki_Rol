import { describe, expect, it } from "vitest";
import { moonPhase, phaseNames } from ".";

const moon = { cycleDays: 8, offsetDays: 0 };

describe("moonPhase", () => {
  it("nombra las fases, también con días negativos", () => {
    expect(moonPhase(moon, 0)).toEqual({ value: 0, name: "nueva" });
    expect(moonPhase(moon, 4)).toEqual({ value: 0.5, name: "llena" });
    expect(moonPhase(moon, -4)).toEqual({ value: 0.5, name: "llena" });
  });

  it("recorre las ocho fases en un ciclo", () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7].map((day) => moonPhase(moon, day).name)).toEqual(phaseNames);
  });

  it("al final del ciclo vuelve a nueva", () => {
    expect(moonPhase({ cycleDays: 29, offsetDays: 0 }, 28).name).toBe("nueva");
  });

  it("corre el ciclo con el desfase", () => {
    expect(moonPhase({ cycleDays: 8, offsetDays: 3 }, 3).name).toBe("nueva");
  });
});
