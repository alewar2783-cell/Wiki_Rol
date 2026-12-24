import { describe, expect, it } from "vitest";
import { itemZone, zoneOf, slotFor } from "./equipment-zones";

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

describe("slotFor", () => {
  const slot = (key: string, label: string, used = 0, capacity = 2) => ({
    key,
    label,
    used,
    capacity,
  });
  const item = (name: string, types: string[] = []) => ({ name, types, slotCost: 1 });
  const slots = [
    slot("anillos", "Anillos"),
    slot("brazaletes", "Brazaletes"),
    slot("mano", "Mano principal"),
  ];
  it("pone cada cosa en el espacio que se llama como ella, por nombre o por tipo", () => {
    expect(slotFor(item("Anillo de fuego"), slots)).toBe("anillos");
    expect(slotFor(item("La promesa", ["Brazalete"]), slots)).toBe("brazaletes");
  });
  it("sin una respuesta clara o sin lugar, no elige", () => {
    expect(slotFor(item("Daga", ["Arma"]), slots)).toBeNull();
    expect(slotFor(item("Anillo de fuego"), [slot("a", "Anillos", 2)])).toBeNull();
    expect(slotFor(item("Anillo brazalete"), slots)).toBeNull();
  });
});
