import { describe, expect, it } from "vitest";
import { isBodyFact, meterPercent, primaryGroups, statGroups } from "./stat-groups";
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

describe("statGroups", () => {
  it("separa mente, manos y magia; lo desconocido va en otras", () => {
    const keys = ["suerte", "mano_derecha", "manejo_magico", "manejo_espada", "cocina"];
    expect(
      statGroups(keys.map(field)).map((group) => [group.key, group.fields.map((one) => one.key)]),
    ).toEqual([
      ["mente", ["suerte"]],
      ["manos", ["mano_derecha", "manejo_espada"]],
      ["magia", ["manejo_magico"]],
      ["otras", ["cocina"]],
    ]);
  });
});

describe("isBodyFact", () => {
  it("reconoce la clave aunque lleve el código de un dato propio", () => {
    expect(isBodyFact({ key: "edad_1a2b3c4d" })).toBe(true);
    expect(isBodyFact({ key: "alineamiento" })).toBe(false);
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
