import { describe, expect, it } from "vitest";
import { sheetDefinitionSchema } from "./definition";
import { optionColor } from "./option-colors";

describe("colores de las opciones", () => {
  it("una opción con color da la variable del tema; sin color o con un id raro, null", () => {
    expect(optionColor({ Arma: "danger" }, "Arma")).toBe("var(--wiki-danger)");
    expect(optionColor({ Arma: "danger" }, "Poli")).toBeNull();
    expect(optionColor({ Arma: "#ff0000" }, "Arma")).toBeNull();
    expect(optionColor(undefined, "Arma")).toBeNull();
  });

  it("el molde acepta colores del tema y rechaza colores libres; los moldes viejos siguen válidos", () => {
    const base = {
      modules: [{ key: "identidad", label: "Identidad", group: "hud", fields: [] }],
    };
    const ok = sheetDefinitionSchema.safeParse({
      ...base,
      itemOptions: { types: ["Arma"], rarities: [], colors: { Arma: "danger" } },
    });
    expect(ok.success).toBe(true);
    const bad = sheetDefinitionSchema.safeParse({
      ...base,
      itemOptions: { types: ["Arma"], rarities: [], colors: { Arma: "#ff0000" } },
    });
    expect(bad.success).toBe(false);
    expect(
      sheetDefinitionSchema.safeParse({ ...base, itemOptions: { types: [], rarities: [] } })
        .success,
    ).toBe(true);
  });
});
