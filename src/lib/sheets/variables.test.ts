import { describe, expect, test } from "vitest";
import { LOCKED } from "@/engines/formula/evaluate";
import { ok } from "@/engines/formula/parse";
import { resolveVariables } from "@/lib/dice/roll-input";
import {
  applyIncomingValue,
  fieldDisplay,
  parseAtLeast,
  parseNumberInput,
  type SheetField,
  sheetDiceNotations,
  sheetVariables,
} from "./variables";

function field(
  key: string,
  kind: SheetField["kind"],
  value: Record<string, unknown>,
  extra: Partial<SheetField> = {},
): SheetField {
  return {
    id: key,
    moduleId: "m",
    key,
    label: key,
    kind,
    config: {},
    value,
    formula: null,
    origin: "template",
    isHidden: false,
    position: "a0",
    ...extra,
  };
}

describe("sheetVariables", () => {
  const base = [
    field("fuerza", "number", { number: 16 }),
    field("mod_fuerza", "number", {}, { formula: "floor((@fuerza - 10) / 2)" }),
    field("vida", "resource", { current: 7, max: 10 }, { config: { display: "bar" } }),
    field("comp_x", "checkbox", { checked: true }),
    field("sin_marcar", "checkbox", {}),
    field("envenenado", "status", { on: true }),
    field("ent_fuerza", "training", { current: 2, target: null }),
    field("nota", "text", { text: "hola" }),
    field("dado", "dice", { notation: "D34" }),
  ];

  test("cada tipo expone lo suyo", () => {
    const vars = sheetVariables(base);
    expect(vars.fuerza).toEqual(ok(16));
    expect(vars.mod_fuerza).toEqual(ok(3));
    expect(vars.vida).toEqual(ok(7));
    expect(vars.vida_max).toEqual(ok(10));
    expect(vars.comp_x).toEqual(ok(1));
    expect(vars.sin_marcar).toEqual(ok(0));
    expect(vars.envenenado).toEqual(ok(1));
    expect(vars.ent_fuerza).toEqual(ok(2));
  });

  test("textos y dados no entran en las fórmulas", () => {
    const vars = sheetVariables(base);
    expect(vars.nota).toBeUndefined();
    expect(vars.dado).toBeUndefined();
  });

  test("la corrección manual manda sobre la fórmula", () => {
    const vars = sheetVariables([
      field("fuerza", "number", { number: 16 }),
      field("mod_fuerza", "number", { override: 9 }, { formula: "floor((@fuerza - 10) / 2)" }),
    ]);
    expect(vars.mod_fuerza).toEqual(ok(9));
  });

  test("el máximo de un recurso puede ser una fórmula", () => {
    const vars = sheetVariables([
      field("nivel", "number", { number: 3 }),
      field("vida", "resource", { current: 1, max: 99 }, { formula: "@nivel * 10" }),
    ]);
    expect(vars.vida_max).toEqual(ok(30));
  });

  test("un ciclo da un error claro", () => {
    const vars = sheetVariables([
      field("a", "number", {}, { formula: "@b + 1" }),
      field("b", "number", {}, { formula: "@a + 1" }),
    ]);
    expect(vars.a).toMatchObject({ ok: false, error: { code: "cycle" } });
  });

  test("un número vacío no tiene valor", () => {
    const vars = sheetVariables([
      field("vacio", "number", { number: null }),
      field("usa", "number", {}, { formula: "@vacio + 1" }),
    ]);
    expect(vars.vacio).toMatchObject({ ok: false, error: { message: "@vacio no tiene valor." } });
    expect(vars.usa).toMatchObject({ ok: false });
  });

  test("una clave repetida da error en vez de elegir una", () => {
    const vars = sheetVariables([
      field("vida", "resource", { current: 1, max: 2 }),
      field("vida_max", "number", { number: 5 }),
    ]);
    expect(vars.vida_max).toMatchObject({ ok: false });
  });

  test("lo oculto: la fórmula queda 🔒, nunca un número", () => {
    const vars = sheetVariables(
      [field("resistencia", "number", {}, { formula: "10 - @corrupcion" })],
      ["corrupcion"],
    );
    expect(vars.resistencia).toEqual(ok(LOCKED));
  });

  test("una variable que no existe da error, no un cero", () => {
    const vars = sheetVariables([field("usa", "number", {}, { formula: "@nadie + 1" })]);
    expect(vars.usa).toMatchObject({ ok: false, error: { code: "unknown-variable" } });
  });
});

describe("parseNumberInput", () => {
  test("acepta coma decimal, vacío y signo", () => {
    expect(parseNumberInput("3,5")).toEqual({ ok: true, value: 3.5 });
    expect(parseNumberInput("3.5")).toEqual({ ok: true, value: 3.5 });
    expect(parseNumberInput(" -2 ")).toEqual({ ok: true, value: -2 });
    expect(parseNumberInput("")).toEqual({ ok: true, value: null });
    expect(parseNumberInput("   ")).toEqual({ ok: true, value: null });
  });

  test("entiende el punto de los miles", () => {
    expect(parseNumberInput("10.000")).toEqual({ ok: true, value: 10000 });
    expect(parseNumberInput("1.000.000")).toEqual({ ok: true, value: 1000000 });
    expect(parseNumberInput("1.5")).toEqual({ ok: true, value: 1.5 });
    expect(parseNumberInput("3,5")).toEqual({ ok: true, value: 3.5 });
    expect(parseNumberInput("abc")).toEqual({ ok: false });
  });

  test("rechaza lo que no es un número", () => {
    expect(parseNumberInput("hola")).toEqual({ ok: false });
    expect(parseNumberInput("1,2,3")).toEqual({ ok: false });
    expect(parseNumberInput("1e400")).toEqual({ ok: false });
  });
});

describe("applyIncomingValue", () => {
  test("lo que estás escribiendo no se pisa", () => {
    expect(applyIncomingValue(true, "12", "99")).toBe("12");
    expect(applyIncomingValue(false, "12", "99")).toBe("99");
  });
});

describe("fieldDisplay", () => {
  const show = (target: SheetField, others: SheetField[] = [], locked: string[] = []) =>
    fieldDisplay(target, sheetVariables([target, ...others], locked));

  test("número con unidad y con decimales", () => {
    expect(show(field("rango", "number", { number: 2 }, { config: { unit: "t" } }))).toMatchObject({
      kind: "value",
      text: "2t",
      number: 2,
    });
    expect(show(field("x", "number", { number: 2.5 }))).toMatchObject({ text: "2,5" });
  });

  test("número vacío se muestra vacío, sin error", () => {
    expect(show(field("x", "number", {}))).toEqual({
      kind: "value",
      text: "",
      number: null,
      fromFormula: false,
      overridden: false,
    });
  });

  test("calculado y corregido", () => {
    const base = field("fuerza", "number", { number: 16 });
    const formula = "floor((@fuerza - 10) / 2)";
    expect(show(field("mod", "number", {}, { formula }), [base])).toMatchObject({
      text: "3",
      fromFormula: true,
      overridden: false,
    });
    expect(show(field("mod", "number", { override: 9 }, { formula }), [base])).toMatchObject({
      text: "9",
      fromFormula: true,
      overridden: true,
    });
  });

  test("recurso y entrenamiento", () => {
    expect(show(field("vida", "resource", { current: 7, max: 10 }))).toMatchObject({
      text: "7/10",
      number: 7,
      max: 10,
    });
    // El texto lleva el punto de miles: el máximo va aparte, como número
    expect(show(field("mana", "resource", { current: 500, max: 100_000 }))).toMatchObject({
      text: "500/100.000",
      max: 100_000,
    });
    expect(show(field("ent", "training", { current: 0, target: null }))).toMatchObject({
      text: "0/?",
    });
    expect(show(field("ent", "training", { current: 61, target: 260 }))).toMatchObject({
      text: "61/260",
    });
  });

  test("texto, dado, casilla y estado", () => {
    expect(show(field("t", "text", { text: "hasta nivel 7" }))).toMatchObject({
      text: "hasta nivel 7",
    });
    expect(show(field("d", "dice", { notation: "D34" }))).toMatchObject({
      text: "D34",
      number: null,
    });
    expect(show(field("c", "checkbox", { checked: true }))).toMatchObject({
      text: "sí",
      number: 1,
    });
    expect(show(field("s", "status", {}))).toMatchObject({ text: "no", number: 0 });
  });

  test("🔒 y errores", () => {
    expect(show(field("r", "number", {}, { formula: "10 - @oculta" }), [], ["oculta"])).toEqual({
      kind: "locked",
    });
    expect(show(field("r", "number", {}, { formula: "1 / 0" }))).toEqual({
      kind: "error",
      message: "No se puede dividir entre cero.",
    });
    expect(
      show(field("vida", "resource", { current: 1 }, { formula: "@oculta" }), [], ["oculta"]),
    ).toEqual({ kind: "locked" });
  });
});

describe("tiradas con dados de la ficha", () => {
  test("sheetDiceNotations junta los dados con valor", () => {
    expect(
      sheetDiceNotations([
        field("vel", "dice", { notation: "D34" }),
        field("otro", "dice", {}),
        field("x", "number", { number: 1 }),
      ]),
    ).toEqual({ vel: "D34" });
  });

  test("@dado se cambia por su tirada", () => {
    expect(resolveVariables("1d20 + @dado_vel", {}, { dado_vel: "D34" })).toEqual({
      ok: true,
      value: "1d20 + 1d34",
    });
    expect(resolveVariables("@dano * 2", {}, { dano: "2d6 + 1" })).toEqual({
      ok: true,
      value: "(2d6 + 1) * 2",
    });
  });

  test("un dado puede usar variables de la ficha", () => {
    expect(resolveVariables("@dano", { fuerza: ok(3) }, { dano: "1d6 + @fuerza" })).toEqual({
      ok: true,
      value: "(1d6 + 3)",
    });
  });
});

describe("parseAtLeast", () => {
  test("por debajo del mínimo no vale: escribir -50 no es gastar 50", () => {
    expect(parseAtLeast("-50", 0)).toEqual({ ok: false });
    expect(parseAtLeast("0", 0)).toEqual({ ok: true, value: 0 });
    expect(parseAtLeast("10.000", 0)).toEqual({ ok: true, value: 10000 });
    expect(parseAtLeast("", 0)).toEqual({ ok: true, value: null });
    expect(parseAtLeast("hola", 0)).toEqual({ ok: false });
  });

  test("sin mínimo, un negativo vale", () => {
    expect(parseAtLeast("-3", undefined)).toEqual({ ok: true, value: -3 });
  });
});
