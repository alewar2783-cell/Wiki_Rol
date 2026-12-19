import { describe, expect, it } from "vitest";
import { LOCKED } from "@/engines/formula/evaluate";
import {
  counterOf,
  formatResult,
  formulaOf,
  formulaResult,
  isSheetBlock,
  newSheetContent,
  pageVariables,
  progressAt,
  progressMax,
  progressOf,
  sheetBlockKeys,
  statusItemsOf,
  stepCounter,
  uniqueKey,
} from "./sheet";

const block = (type: string, content: Record<string, unknown>) => ({
  id: crypto.randomUUID(),
  type,
  content,
});

describe("leer los bloques de ficha", () => {
  it("rellena lo que falta con valores por defecto", () => {
    expect(counterOf({})).toEqual({ key: "", label: "", value: 0, min: null, max: null, step: 1 });
    expect(progressOf({ value: 3 })).toMatchObject({ value: 3, max: 10, color: "red" });
    expect(statusItemsOf({})).toEqual([]);
    expect(formulaOf({ expression: "1 + 1" })).toEqual({
      key: "",
      label: "",
      expression: "1 + 1",
    });
  });

  it("un contenido mal formado no rompe la página", () => {
    expect(counterOf({ value: "mucho" }).value).toBe(0);
    expect(progressOf({ color: "fucsia" }).color).toBe("red");
  });

  it("sabe cuáles son de ficha", () => {
    expect(isSheetBlock("counter")).toBe(true);
    expect(isSheetBlock("paragraph")).toBe(false);
  });
});

describe("contadores y barras", () => {
  const counter = { key: "x", label: "X", value: 9, min: 0, max: 10, step: 1 };

  it("− y + sin salirse de los límites", () => {
    expect(stepCounter(counter, 1)).toBe(10);
    expect(stepCounter({ ...counter, value: 10 }, 1)).toBe(10);
    expect(stepCounter({ ...counter, value: 0 }, -1)).toBe(0);
    expect(stepCounter({ ...counter, min: null, value: 0 }, -1)).toBe(-1);
  });

  it("con pasos decimales no aparecen restos raros", () => {
    expect(stepCounter({ ...counter, value: 0.1, step: 0.2, max: null }, 1)).toBe(0.3);
  });

  it("un clic en la barra pone el valor de ese punto", () => {
    expect(progressAt(0.5, 12)).toBe(6);
    expect(progressAt(1.2, 12)).toBe(12);
    expect(progressAt(-1, 12)).toBe(0);
  });
});

describe("claves", () => {
  it("una clave nueva no repite las de la página", () => {
    expect(uniqueKey("Vida", [])).toBe("vida");
    expect(uniqueKey("Vida", ["vida", "vida_2"])).toBe("vida_3");
    expect(uniqueKey("¿?", [])).toBe("valor");
  });

  it("un bloque nuevo trae una clave libre", () => {
    expect(newSheetContent("progress", ["vida"])).toMatchObject({ key: "vida_2", max: 10 });
    expect(newSheetContent("counter", [])).toMatchObject({ key: "contador", value: 0 });
    expect(newSheetContent("status_list", [])).toMatchObject({
      items: [{ key: "envenenado", on: false }],
    });
    expect(newSheetContent("formula", [])).toMatchObject({ key: "", expression: "" });
  });

  it("qué variables define cada bloque (igual que sheet_block_keys en la base)", () => {
    expect(sheetBlockKeys("counter", { key: "fuerza" })).toEqual(["fuerza"]);
    expect(sheetBlockKeys("progress", { key: "vida" })).toEqual(["vida", "vida_max"]);
    expect(sheetBlockKeys("progress", {})).toEqual([]);
    expect(
      sheetBlockKeys("status_list", { items: [{ key: "ciego", label: "Ciego", on: true }] }),
    ).toEqual(["ciego"]);
    expect(sheetBlockKeys("formula", { key: "" })).toEqual([]);
    expect(sheetBlockKeys("paragraph", {})).toEqual([]);
  });
});

describe("variables de la página", () => {
  const blocks = [
    block("counter", { key: "fuerza", value: 16 }),
    block("formula", { key: "mod_fuerza", expression: "floor((@fuerza - 10) / 2)" }),
    block("progress", { key: "vida", value: 8, max_formula: "10 + @mod_fuerza" }),
    block("status_list", {
      items: [
        { key: "envenenado", label: "Envenenado", on: true },
        { key: "ciego", label: "Ciego", on: false },
      ],
    }),
    block("paragraph", {}),
  ];
  const properties = [
    { key: "nivel", type: "number" as const, value: { number: 3 } },
    { key: "carisma", type: "number" as const, value: null },
    { key: "inspirado", type: "checkbox" as const, value: { checked: true } },
    { key: "rango", type: "text" as const, value: { text: "Rey" } },
  ];

  it("reúne contadores, barras, casillas, fórmulas e Infobox", () => {
    const variables = pageVariables(blocks, properties);
    expect(variables.fuerza).toEqual({ ok: true, value: 16 });
    expect(variables.mod_fuerza).toEqual({ ok: true, value: 3 });
    expect(variables.vida).toEqual({ ok: true, value: 8 });
    expect(variables.vida_max).toEqual({ ok: true, value: 13 });
    expect(variables.envenenado).toEqual({ ok: true, value: 1 });
    expect(variables.ciego).toEqual({ ok: true, value: 0 });
    expect(variables.nivel).toEqual({ ok: true, value: 3 });
    expect(variables.inspirado).toEqual({ ok: true, value: 1 });
    expect(variables.rango).toBeUndefined();
    expect(variables.carisma).toEqual({
      ok: false,
      error: { code: "variable", message: "@carisma no tiene valor." },
    });
  });

  it("una clave repetida se avisa", () => {
    const variables = pageVariables(
      [block("counter", { key: "nivel", value: 1 })],
      [{ key: "nivel", type: "number", value: { number: 3 } }],
    );
    expect(variables.nivel).toEqual({
      ok: false,
      error: { code: "variable", message: "Hay dos variables @nivel: cambia la clave de una." },
    });
  });

  it("lo oculto queda en 🔒, y lo que lo usa también", () => {
    const variables = pageVariables(blocks, properties, ["fuerza", "lealtad"]);
    expect(variables.fuerza).toEqual({ ok: true, value: LOCKED });
    expect(variables.lealtad).toEqual({ ok: true, value: LOCKED });
    expect(variables.mod_fuerza).toEqual({ ok: true, value: LOCKED });
    expect(variables.vida_max).toEqual({ ok: true, value: LOCKED });
  });

  it("el resultado de un bloque de fórmula y el máximo de una barra", () => {
    const variables = pageVariables(blocks, properties, ["lealtad"]);
    expect(formulaResult(formulaOf({ expression: "@fuerza * 2" }), variables)).toEqual({
      ok: true,
      value: 32,
    });
    expect(formulaResult(formulaOf({ key: "mod_fuerza", expression: "x" }), variables)).toEqual({
      ok: true,
      value: 3,
    });
    expect(formulaResult(formulaOf({ expression: "@lealtad" }), variables)).toEqual({
      ok: true,
      value: LOCKED,
    });
    expect(formulaResult(formulaOf({ expression: " " }), variables).ok).toBe(false);
    expect(progressMax(progressOf({ max: 7 }), variables)).toEqual({ ok: true, value: 7 });
    expect(progressMax(progressOf({ key: "vida", max_formula: "x" }), variables)).toEqual({
      ok: true,
      value: 13,
    });
    expect(progressMax(progressOf({ max_formula: "@nivel * 5" }), variables)).toEqual({
      ok: true,
      value: 15,
    });
  });

  it("escribe los resultados como en papel", () => {
    expect(formatResult(3)).toBe("3");
    expect(formatResult(-1.5)).toBe("-1,5");
    expect(formatResult(2 / 3)).toBe("0,67");
    expect(formatResult(LOCKED)).toBe("oculto");
  });
});
