import { describe, expect, it } from "vitest";
import { barColorOf, coinColors } from "./resource-colors";
import type { SheetField } from "./variables";

const field = (key: string, config: Record<string, unknown> = {}) =>
  ({ id: key, key, config }) as unknown as SheetField;
const coin = (key: string, config = {}) => field(key, { coin_value: 1, ...config });

describe("colores de barras y monedas", () => {
  it("una barra usa el color guardado y, si no hay o no existe, el de su nombre", () => {
    expect(barColorOf(field("vida"))).toBe("hp");
    expect(barColorOf(field("mana"))).toBe("mp");
    expect(barColorOf(field("energia"))).toBe("accent");
    expect(barColorOf(field("vida", { color: "success" }))).toBe("success");
    expect(barColorOf(field("vida", { color: "#f00" }))).toBe("hp");
  });

  it("las monedas propias no repiten el color del oro ni el de la anterior", () => {
    const colors = coinColors([coin("oro"), coin("gema"), coin("perla"), field("fuerza")]);
    expect(new Set(Object.values(colors)).size).toBe(3);
    expect(colors.fuerza).toBeUndefined();
  });

  it("una moneda con color elegido lo usa", () => {
    expect(coinColors([coin("gema", { color: "hp" })]).gema).toBe("var(--res-hp)");
  });
});
