import { describe, expect, it } from "vitest";
import { itemZone, zoneOf } from "./equipment-zones";

describe("zoneOf", () => {
  it("reparte los espacios de una ficha armada a mano", () => {
    const cases: [string, string][] = [
      ["Casco", "cabeza"],
      ["Lentes", "cabeza"],
      ["Gorros", "cabeza"],
      ["Pechera", "cuerpo"],
      ["Colgantes", "cuerpo"],
      ["Coderas", "brazos"],
      ["Anillos", "brazos"],
      ["Brazaletes/Tobilleras", "brazos"],
      ["Mano principal", "armas"],
      ["Botas", "piernas"],
      ["Rodilleras", "piernas"],
    ];
    for (const [slot, zone] of cases) expect([slot, zoneOf(slot)]).toEqual([slot, zone]);
  });
  it("lo que no se reconoce va a Reliquias", () => {
    expect(zoneOf("Normales")).toBe("reliquias");
    expect(zoneOf("Cosa rara")).toBe("reliquias");
  });
});

describe("itemZone", () => {
  it("usa el tipo para armas y reliquias, y el nombre para lo demás", () => {
    expect(itemZone({ name: "Ojo de cristal", types: ["Reliquia"] })).toBe("reliquias");
    expect(itemZone({ name: "Bastón", types: ["Poli", "Arma"] })).toBe("armas");
    expect(itemZone({ name: "Botas de viento", types: ["Armadura"] })).toBe("piernas");
    expect(itemZone({ name: "Anillo de fuego", types: ["Accesorio"] })).toBe("brazos");
    expect(itemZone({ name: "Cosa rara", types: [] })).toBe("reliquias");
  });
});
