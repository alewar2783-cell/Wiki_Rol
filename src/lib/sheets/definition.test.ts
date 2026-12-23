import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import {
  ABILITIES_MODULE,
  MINIS_MODULE,
  fieldValueSchema,
  OBJECTS_MODULE,
  playerFieldKinds,
  sheetDefinitionSchema,
  sheetFieldKinds,
} from "./definition";

const identidad = { key: "identidad", label: "Identidad", group: "hud", fields: [] };

function presets(file = "20261112130000_sheet_presets.sql"): unknown[] {
  const sql = readFileSync(join(process.cwd(), "supabase/migrations", file), "utf8");
  return [...sql.matchAll(/\$json\$([\s\S]*?)\$json\$/g)].map((match) =>
    JSON.parse(match[1] as string),
  );
}

describe("sheetDefinitionSchema", () => {
  test("los presets de la migración cumplen el esquema", () => {
    const all = presets();
    expect(all).toHaveLength(3);
    for (const preset of all) {
      const result = sheetDefinitionSchema.safeParse(preset);
      expect(result.error?.issues ?? []).toEqual([]);
    }
  });

  test("rechaza claves duplicadas entre módulos", () => {
    const field = { key: "vida", label: "Vida", kind: "text" };
    const result = sheetDefinitionSchema.safeParse({
      modules: [
        { ...identidad, fields: [field] },
        { key: "otro", label: "Otro", group: "stats", fields: [field] },
      ],
    });
    expect(result.success).toBe(false);
  });

  test("rechaza un molde sin identidad o con identidad apagada", () => {
    expect(sheetDefinitionSchema.safeParse({ modules: [] }).success).toBe(false);
    expect(
      sheetDefinitionSchema.safeParse({ modules: [{ ...identidad, enabled: false }] }).success,
    ).toBe(false);
  });

  test("un recurso exige display bar, pips o counter", () => {
    const withConfig = (config: unknown) => ({
      modules: [
        {
          ...identidad,
          fields: [{ key: "vida", label: "Vida", kind: "resource", config }],
        },
      ],
    });
    expect(sheetDefinitionSchema.safeParse(withConfig({})).success).toBe(false);
    expect(sheetDefinitionSchema.safeParse(withConfig({ display: "torta" })).success).toBe(false);
    expect(sheetDefinitionSchema.safeParse(withConfig({ display: "pips" })).success).toBe(true);
    expect(sheetDefinitionSchema.safeParse(withConfig({ display: "boxes" })).success).toBe(true);
  });

  test("rechaza un valor por defecto que no corresponde a su tipo", () => {
    const result = sheetDefinitionSchema.safeParse({
      modules: [
        {
          ...identidad,
          fields: [{ key: "a", label: "A", kind: "number", default: { number: "diez" } }],
        },
      ],
    });
    expect(result.success).toBe(false);
  });

  test("rechaza una clave con mayúsculas o espacios", () => {
    const result = sheetDefinitionSchema.safeParse({
      modules: [{ ...identidad, fields: [{ key: "Mi Campo", label: "A", kind: "text" }] }],
    });
    expect(result.success).toBe(false);
  });
});

describe("inventario en el molde", () => {
  const withModule = (module: unknown, extra: object = {}) => ({
    modules: [identidad, module],
    ...extra,
  });
  const economia = (field: object, group = "inventario") =>
    withModule({ key: "economia", label: "Economía", group, fields: [field] });
  const parses = (definition: unknown) => sheetDefinitionSchema.safeParse(definition).success;
  const coin = (coin_value: unknown, extra: object = {}) => ({
    key: "oro",
    label: "Oro",
    kind: "number",
    config: { coin_value },
    ...extra,
  });

  test("una moneda es un número con coin_value entero, sin fórmula, en un módulo de inventario", () => {
    expect(parses(economia(coin(100)))).toBe(true);
    expect(parses(economia(coin(1_000_000_000_000)))).toBe(true);
    for (const value of [0, 1.5, 1_000_000_000_001, "10"]) {
      expect(parses(economia(coin(value)))).toBe(false);
    }
    expect(parses(economia(coin(10, { formula: "1 + 1" })))).toBe(false);
    expect(parses(economia(coin(10, { kind: "text" })))).toBe(false);
    expect(parses(economia(coin(10), "stats"))).toBe(false);
  });

  test("un espacio guarda capacity entera de 0 a 999 y vive en un módulo de inventario", () => {
    const slot = (capacity: unknown) => ({
      key: "esp_anillos",
      label: "Anillos",
      kind: "slot",
      default: { capacity },
    });
    expect(parses(economia(slot(20)))).toBe(true);
    expect(parses(economia(slot(0)))).toBe(true);
    expect(parses(economia(slot(1000)))).toBe(false);
    expect(parses(economia(slot(1.5)))).toBe(false);
    expect(parses(economia(slot(-1)))).toBe(false);
    expect(parses(economia(slot(20), "stats"))).toBe(false);
  });

  test("el módulo objetos tiene grupo inventario y ningún campo", () => {
    const objetos = { key: OBJECTS_MODULE, label: "Objetos", group: "inventario", fields: [] };
    expect(parses(withModule(objetos))).toBe(true);
    expect(parses(withModule({ ...objetos, group: "stats" }))).toBe(false);
    expect(
      parses(withModule({ ...objetos, fields: [{ key: "a", label: "A", kind: "text" }] })),
    ).toBe(false);
  });

  test("el módulo habilidades tiene grupo habilidades y ningún campo", () => {
    const habilidades = {
      key: ABILITIES_MODULE,
      label: "Habilidades",
      group: "habilidades",
      fields: [],
    };
    expect(parses(withModule(habilidades))).toBe(true);
    expect(parses(withModule({ ...habilidades, group: "stats" }))).toBe(false);
    expect(
      parses(withModule({ ...habilidades, fields: [{ key: "a", label: "A", kind: "text" }] })),
    ).toBe(false);
  });

  test("abilityOptions admite hasta 40 categorías de 1 a 40 letras, sin repetir", () => {
    const options = (categories: string[]) => ({
      modules: [identidad],
      abilityOptions: { categories },
    });
    expect(parses(options(["Hechizos"]))).toBe(true);
    expect(parses(options(Array.from({ length: 40 }, (_, index) => `C${index}`)))).toBe(true);
    expect(parses(options(Array.from({ length: 41 }, (_, index) => `C${index}`)))).toBe(false);
    expect(parses(options([""]))).toBe(false);
    expect(parses(options(["x".repeat(41)]))).toBe(false);
    expect(parses(options(["Hechizos", "Hechizos"]))).toBe(false);
  });

  test("config.negative solo va en un recurso", () => {
    const field = (kind: string, config: object) => ({
      key: "mana",
      label: "Maná",
      kind,
      config,
    });
    const stats = (f: unknown) =>
      withModule({ key: "stats", label: "Stats", group: "stats", fields: [f] });
    expect(parses(stats(field("resource", { display: "bar", negative: true })))).toBe(true);
    expect(parses(stats(field("number", { negative: true })))).toBe(false);
  });

  test("itemOptions admite hasta 40 opciones de hasta 60 caracteres", () => {
    const options = (types: string[]) => ({
      modules: [identidad],
      itemOptions: { types, rarities: ["Común"] },
    });
    expect(parses(options(["Arma"]))).toBe(true);
    expect(parses(options(Array.from({ length: 40 }, (_, index) => `T${index}`)))).toBe(true);
    expect(parses(options(Array.from({ length: 41 }, (_, index) => `T${index}`)))).toBe(false);
    expect(parses(options(["x".repeat(61)]))).toBe(false);
    expect(parses(options([""]))).toBe(false);
  });

  test("los presets, unidos a sus módulos de inventario, cumplen el esquema", () => {
    const base = presets() as { modules: unknown[] }[];
    const inventory = presets("20261113130000_inventory_presets.sql") as {
      modules: unknown[];
      itemOptions: unknown;
    }[];
    expect(inventory).toHaveLength(3);
    base.forEach((preset, index) => {
      const extra = inventory[index];
      const result = sheetDefinitionSchema.safeParse({
        modules: [...preset.modules, ...(extra?.modules ?? [])],
        itemOptions: extra?.itemOptions,
      });
      expect(result.error?.issues ?? []).toEqual([]);
    });
  });

  test("el módulo minifichas tiene grupo minifichas y ningún campo", () => {
    const minifichas = {
      key: MINIS_MODULE,
      label: "Mini-fichas",
      group: "minifichas",
      fields: [],
    };
    expect(parses(withModule(minifichas))).toBe(true);
    expect(parses(withModule({ ...minifichas, group: "stats" }))).toBe(false);
    expect(
      parses(withModule({ ...minifichas, fields: [{ key: "a", label: "A", kind: "text" }] })),
    ).toBe(false);
  });

  test("los presets, unidos a inventario y habilidades, cumplen el esquema", () => {
    const base = presets() as { modules: unknown[] }[];
    const inventory = presets("20261113130000_inventory_presets.sql") as {
      modules: unknown[];
      itemOptions: unknown;
    }[];
    const abilities = presets("20261115200000_ability_presets.sql") as {
      modules: unknown[];
      abilityOptions?: { categories: string[] };
    }[];
    expect(abilities).toHaveLength(3);
    base.forEach((preset, index) => {
      const withInventory = inventory[index];
      const extra = abilities[index];
      const result = sheetDefinitionSchema.safeParse({
        modules: [...preset.modules, ...(withInventory?.modules ?? []), ...(extra?.modules ?? [])],
        itemOptions: withInventory?.itemOptions,
        ...(extra?.abilityOptions ? { abilityOptions: extra.abilityOptions } : {}),
      });
      expect(result.error?.issues ?? []).toEqual([]);
    });
    // D&D Simplificado y Rolleandou traen el módulo y las cuatro categorías; En blanco no cambia
    for (const index of [0, 1]) {
      expect(abilities[index]?.modules).toHaveLength(1);
      expect(abilities[index]?.abilityOptions?.categories).toEqual([
        "Hechizos",
        "Técnicas",
        "Pasivas",
        "Competencias",
      ]);
    }
    expect(abilities[2]?.modules).toEqual([]);
  });

  test("los moldes de mini-ficha de fábrica y el módulo minifichas cumplen el esquema", () => {
    const blocks = presets("20261116150000_mini_presets.sql") as {
      modules: { key: string }[];
      abilityOptions?: { categories: string[] };
    }[];
    // Cuatro moldes de mini-ficha, y después el módulo para D&D, Rolleandou y En blanco
    expect(blocks).toHaveLength(7);
    for (const preset of blocks.slice(0, 4)) {
      const result = sheetDefinitionSchema.safeParse(preset);
      expect(result.error?.issues ?? []).toEqual([]);
      expect(preset.modules.map((module) => module.key)).toContain("identidad");
      expect(preset.modules.map((module) => module.key)).not.toContain(MINIS_MODULE);
    }
    const minis = blocks.slice(4);
    expect(minis[0]?.modules.map((module) => module.key)).toEqual([MINIS_MODULE]);
    expect(minis[1]?.modules.map((module) => module.key)).toEqual([MINIS_MODULE]);
    expect(minis[2]?.modules).toEqual([]);
  });

  test("playerFieldKinds no incluye espacios", () => {
    expect(playerFieldKinds).not.toContain("slot");
    expect(playerFieldKinds).toContain("number");
  });
});

describe("fieldValueSchema", () => {
  test("hay un esquema para cada tipo", () => {
    for (const kind of sheetFieldKinds) expect(fieldValueSchema(kind)).toBeDefined();
  });

  test("training acepta target null y 0,6 como 0.6 ya convertido", () => {
    expect(fieldValueSchema("training").safeParse({ current: 0.6, target: null }).success).toBe(
      true,
    );
    expect(fieldValueSchema("training").safeParse({ current: "0,6", target: null }).success).toBe(
      false,
    );
  });

  test("number admite vacío y corrección manual, pero no texto", () => {
    expect(fieldValueSchema("number").safeParse({ number: null }).success).toBe(true);
    expect(fieldValueSchema("number").safeParse({ number: 3, override: 5 }).success).toBe(true);
    expect(fieldValueSchema("number").safeParse({ number: "tres" }).success).toBe(false);
  });

  test("dice valida la notación con el motor de dados", () => {
    expect(fieldValueSchema("dice").safeParse({ notation: "D34" }).success).toBe(true);
    expect(fieldValueSchema("dice").safeParse({ notation: "2d6+1" }).success).toBe(true);
    expect(fieldValueSchema("dice").safeParse({ notation: "hola" }).success).toBe(false);
  });

  test("no deja colar claves de otro tipo", () => {
    expect(fieldValueSchema("status").safeParse({ on: true, extra: 1 }).success).toBe(false);
  });
});

describe("efectos de un estado", () => {
  const withField = (field: Record<string, unknown>) => ({
    modules: [
      { ...identidad, fields: [] },
      { key: "estados", label: "Estados", group: "stats", fields: [field] },
    ],
  });
  const status = (effects: unknown) => ({
    key: "furia",
    label: "Furia",
    kind: "status",
    config: { effects },
  });
  const effect = (patch: Record<string, unknown> = {}) => ({
    target: "fuerza",
    step: "sumar",
    value: 2,
    ...patch,
  });

  test("un estado acepta hasta 20 efectos", () => {
    expect(sheetDefinitionSchema.safeParse(withField(status([effect()]))).success).toBe(true);
    const twenty = Array.from({ length: 20 }, () => effect());
    expect(sheetDefinitionSchema.safeParse(withField(status(twenty))).success).toBe(true);
  });

  test("rechaza 21 efectos", () => {
    const tooMany = Array.from({ length: 21 }, () => effect());
    expect(sheetDefinitionSchema.safeParse(withField(status(tooMany))).success).toBe(false);
  });

  test.each([
    ["un valor fuera de rango", effect({ value: 1_000_001 })],
    ["un valor que no es número", effect({ value: "mucho" })],
    ["un objetivo con mayúsculas", effect({ target: "Fuerza" })],
    ["un paso vacío", effect({ step: "" })],
    ["una clave de más", effect({ hidden: true })],
  ])("rechaza %s", (_name, bad) => {
    expect(sheetDefinitionSchema.safeParse(withField(status([bad]))).success).toBe(false);
  });

  test("rechaza efectos en un campo que no es un estado", () => {
    const number = {
      key: "fuerza",
      label: "Fuerza",
      kind: "number",
      config: { effects: [effect()] },
    };
    expect(sheetDefinitionSchema.safeParse(withField(number)).success).toBe(false);
  });
});
