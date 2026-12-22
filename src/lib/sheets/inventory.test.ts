import { describe, expect, test } from "vitest";
import {
  atLeastZero,
  catalogTakeTarget,
  coinConversion,
  isGrade,
  openItemHref,
  panelState,
  slotUsage,
  takesGrade,
  typeLabels,
  unslottedEquipped,
  visibleItems,
  type ItemFilter,
  type SheetItem,
} from "./inventory";
import type { SheetField } from "./variables";

const item = (name: string, extra: Partial<SheetItem> = {}): SheetItem => ({
  id: name,
  sheetId: "s",
  name,
  equipped: false,
  quantity: 1,
  uses: null,
  types: [],
  rarity: null,
  grade: null,
  slotKey: null,
  slotCost: 1,
  description: "",
  pageId: null,
  position: "a0",
  ...extra,
});
const slot = (key: string, capacity?: number): SheetField => ({
  id: key,
  moduleId: "m",
  key,
  label: key,
  kind: "slot",
  config: {},
  value: capacity === undefined ? {} : { capacity },
  formula: null,
  origin: "template",
  isHidden: false,
  position: "a0",
});
const noFilter: ItemFilter = { search: "", type: null, rarity: null };
const names = (items: readonly SheetItem[]) => items.map((one) => one.name);

describe("slotUsage", () => {
  test("suma lo que ocupan los equipados, y marca lo que se pasa", () => {
    const [usage] = slotUsage(
      [slot("esp_a", 4)],
      [
        item("x", { equipped: true, slotKey: "esp_a", slotCost: 3 }),
        item("y", { equipped: true, slotKey: "esp_a", slotCost: 2 }),
      ],
    );
    expect(usage).toMatchObject({ used: 5, capacity: 4, over: true });
    expect(names(usage?.items ?? [])).toEqual(["x", "y"]);
  });

  test("lo no equipado no cuenta", () => {
    const [usage] = slotUsage([slot("esp_a", 1)], [item("x", { slotKey: "esp_a" })]);
    expect(usage).toMatchObject({ used: 0, over: false, items: [] });
  });

  test("justo en el límite no se pasa, y sin límite cargado es cero", () => {
    const equipped = item("x", { equipped: true, slotKey: "esp_a" });
    expect(slotUsage([slot("esp_a", 1)], [equipped])[0]?.over).toBe(false);
    expect(slotUsage([slot("esp_a")], [equipped])[0]).toMatchObject({ capacity: 0, over: true });
  });
});

describe("unslottedEquipped", () => {
  test("incluye sin espacio y con un espacio que no existe", () => {
    const list = [
      item("sin", { equipped: true }),
      item("raro", { equipped: true, slotKey: "esp_x" }),
      item("ok", { equipped: true, slotKey: "esp_a" }),
      item("guardado", { slotKey: "esp_x" }),
    ];
    expect(names(unslottedEquipped([slot("esp_a", 1)], list))).toEqual(["sin", "raro"]);
  });
});

describe("visibleItems", () => {
  const list = [
    item("Poción", { types: ["Consumible"], rarity: "Común", quantity: 3, position: "a1" }),
    item("Espada", { types: ["Arma"], rarity: "Raro", uses: 2, position: "a2", equipped: true }),
    item("Anillo", { types: ["Accesorio"], position: "a3", uses: 5 }),
  ];
  const byName = { column: "name", direction: "asc" } as const;

  test("busca sin mayúsculas ni acentos", () => {
    expect(names(visibleItems(list, { ...noFilter, search: " POCION " }, byName))).toEqual([
      "Poción",
    ]);
  });

  test("filtra por tipo y rareza", () => {
    expect(names(visibleItems(list, { ...noFilter, type: "Arma" }, byName))).toEqual(["Espada"]);
    expect(names(visibleItems(list, { ...noFilter, rarity: "Común" }, byName))).toEqual(["Poción"]);
  });

  test("ordena en las dos direcciones", () => {
    expect(names(visibleItems(list, noFilter, byName))).toEqual(["Anillo", "Espada", "Poción"]);
    expect(names(visibleItems(list, noFilter, { column: "quantity", direction: "desc" }))[0]).toBe(
      "Poción",
    );
  });

  test("lo vacío queda al final en las dos direcciones", () => {
    expect(names(visibleItems(list, noFilter, { column: "uses", direction: "asc" }))).toEqual([
      "Espada",
      "Anillo",
      "Poción",
    ]);
    expect(names(visibleItems(list, noFilter, { column: "uses", direction: "desc" }))).toEqual([
      "Anillo",
      "Espada",
      "Poción",
    ]);
  });

  test("ordena por equipado y no cambia la lista original", () => {
    expect(names(visibleItems(list, noFilter, { column: "equipped", direction: "desc" }))[0]).toBe(
      "Espada",
    );
    expect(names(list)).toEqual(["Poción", "Espada", "Anillo"]);
  });
});

describe("coinConversion", () => {
  test("usa solo lo que se convierte", () => {
    expect(coinConversion(15, 1, 10)).toEqual({ used: 10, received: 1 });
  });

  test("baja a una moneda menor", () => {
    expect(coinConversion(1, 100, 1)).toEqual({ used: 1, received: 100 });
  });

  test("si no alcanza para una, no usa nada", () => {
    expect(coinConversion(5, 1, 10)).toEqual({ used: 0, received: 0 });
  });

  test("funciona con valores que no son múltiplos", () => {
    expect(coinConversion(2, 3, 2)).toEqual({ used: 2, received: 3 });
  });

  test("no redondea mal con los valores más altos", () => {
    expect(coinConversion(999_999_999_999, 1, 1_000_000)).toEqual({
      used: 999_999_000_000,
      received: 999_999,
    });
  });

  test("una cantidad que no es un entero no convierte", () => {
    expect(coinConversion(1.5, 1, 10)).toEqual({ used: 0, received: 0 });
  });
});

describe("atLeastZero", () => {
  test("lo vacío es 0, lo negativo también, y lo demás queda igual", () => {
    expect(atLeastZero(null)).toBe(0);
    expect(atLeastZero(-3)).toBe(0);
    expect(atLeastZero(5)).toBe(5);
  });
});

describe("openItemHref", () => {
  test("abre el objeto sin salir de la ficha", () => {
    expect(openItemHref("abc")).toBe("?objeto=abc");
  });
});

describe("panelState", () => {
  const anillo = item("Anillo", { id: "11111111-1111-4111-8111-111111111111" });
  const items = [anillo];

  test("sin parámetro o con uno que no es un id, está cerrado", () => {
    expect(panelState(undefined, items)).toEqual({ kind: "closed" });
    expect(panelState("no-es-uuid", items)).toEqual({ kind: "closed" });
  });

  test("un objeto de la ficha se abre", () => {
    expect(panelState(anillo.id, items)).toEqual({ kind: "open", item: anillo });
  });

  test("uno borrado o entregado ya no está", () => {
    expect(panelState("22222222-2222-4222-8222-222222222222", items)).toEqual({ kind: "gone" });
  });
});

describe("el catálogo", () => {
  test("visibleItems también ordena y filtra objetos del catálogo", () => {
    const catalog = [
      { ...item("Poción", { types: ["Consumible"] }), isPublic: true },
      { ...item("Daga", { types: ["Arma"] }), isPublic: false },
    ];
    const shown = visibleItems(
      catalog,
      { search: "", type: null, rarity: null },
      { column: "name", direction: "asc" },
    );
    expect(shown.map((one) => one.name)).toEqual(["Daga", "Poción"]);
    expect(
      visibleItems(
        catalog,
        { search: "", type: "Arma", rarity: null },
        { column: "name", direction: "asc" },
      )[0]?.isPublic,
    ).toBe(false);
  });

  test("catalogTakeTarget: el GM elige la ficha; el jugador toma para la suya, si tiene", () => {
    expect(catalogTakeTarget("gm", null)).toBe("choose");
    expect(catalogTakeTarget("gm", "ficha")).toBe("choose");
    expect(catalogTakeTarget("player", "ficha")).toBe("ficha");
    expect(catalogTakeTarget("player", null)).toBeNull();
  });
});

describe("la categoría de 1 a 10", () => {
  test("va de 1 a 10, con un decimal como mucho", () => {
    expect([1, 3.5, 10, 9.9].map(isGrade)).toEqual([true, true, true, true]);
    expect([0, 0.9, 10.1, 3.55, Number.NaN].some(isGrade)).toBe(false);
  });

  test("la piden los tipos que marcó el molde, y no se esconde si el objeto ya tiene una", () => {
    expect(takesGrade(item("Orbe", { types: ["Reliquia"] }), ["Reliquia"])).toBe(true);
    expect(takesGrade(item("Daga", { types: ["Arma"] }), ["Reliquia"])).toBe(false);
    expect(takesGrade(item("Daga", { types: ["Arma"] }), undefined)).toBe(false);
    expect(takesGrade(item("Orbe", { grade: 2 }), [])).toBe(true);
  });

  test("se lee al lado de su tipo", () => {
    const orbe = item("Orbe", { types: ["Arma", "Reliquia"], grade: 3.5 });
    expect(typeLabels(orbe, ["Reliquia"])).toEqual(["Arma", "Reliquia 3,5"]);
    expect(typeLabels(orbe, [])).toEqual(["Arma", "Reliquia", "3,5"]);
    expect(typeLabels(item("Daga", { types: ["Arma"] }), ["Arma"])).toEqual(["Arma"]);
  });

  test("las rarezas se ordenan como las puso el GM, no por abecedario", () => {
    const list = [
      item("A", { rarity: "Divino" }),
      item("B", { rarity: "Común" }),
      item("C"),
      item("D", { rarity: "Vieja" }),
      item("E", { rarity: "Raro" }),
    ];
    const names = visibleItems(
      list,
      { search: "", type: null, rarity: null },
      { column: "rarity", direction: "asc" },
      ["Común", "Raro", "Divino"],
    ).map((one) => one.name);
    expect(names).toEqual(["B", "E", "A", "D", "C"]);
  });
});
