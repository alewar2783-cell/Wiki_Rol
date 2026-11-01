import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { fieldValueSchema, sheetDefinitionSchema, sheetFieldKinds } from "./definition";

const identidad = { key: "identidad", label: "Identidad", group: "hud", fields: [] };

function presets(): unknown[] {
  const sql = readFileSync(
    join(process.cwd(), "supabase/migrations/20261112130000_sheet_presets.sql"),
    "utf8",
  );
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
