import { describe, expect, it } from "vitest";
import { meterPercent, primaryGroups } from "./stat-groups";
import type { SheetField } from "./variables";

const field = (key: string) => ({ id: key, key }) as unknown as SheetField;

describe("primaryGroups", () => {
  it("reparte por clave y deja lo desconocido en Otras", () => {
    const groups = primaryGroups([field("fuerza"), field("velocidad"), field("carisma")]);
    expect(groups.map((group) => [group.key, group.fields.map((one) => one.key)])).toEqual([
      ["movimiento", ["velocidad"]],
      ["dano", ["fuerza"]],
      ["otras", ["carisma"]],
    ]);
  });
});

describe("meterPercent", () => {
  it("usa el valor absoluto y no se pasa de 100", () => {
    expect(meterPercent(-40)).toBe(40);
    expect(meterPercent(250)).toBe(100);
    expect(meterPercent(1.6, 10)).toBeCloseTo(16);
    expect(meterPercent(null)).toBe(0);
  });
});
