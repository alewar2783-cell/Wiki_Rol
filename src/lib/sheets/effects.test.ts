import { describe, expect, it } from "vitest";
import { LOCKED } from "@/engines/formula/evaluate";
import type { VariableResult } from "@/engines/formula/variables";
import type { SheetDefinition } from "./definition";
import {
  definitionEffectTargets,
  effectTargets,
  type EffectLine,
  liveEffectLines,
  resolveSheetEffects,
  type SheetEffects,
  sheetBreakdowns,
} from "./effects";
import { defaultEffectRecipe, type EffectRecipe } from "./effects-recipe";
import { type SheetField, sheetDiceNotations, sheetVariables } from "./variables";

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

const line = (patch: Partial<EffectLine> = {}): EffectLine => ({
  id: "l1",
  sourceKind: "item",
  sourceId: "i1",
  sourceName: "Anillo",
  target: "fuerza",
  step: "sumar",
  value: 2,
  hidden: false,
  active: true,
  ...patch,
});

const recipe = defaultEffectRecipe();
const numberOf = (all: Record<string, VariableResult>, key: string) => {
  const result = all[key];
  return result?.ok ? result.value : undefined;
};
const strength = (extra: Partial<SheetField> = {}) =>
  field("fuerza", "number", { number: 12 }, extra);

describe("sheetVariables with effects", () => {
  it("applies fijar, sumar and techo in the order of the recipe", () => {
    const lines = [
      line({ step: "techo", value: 20, sourceName: "Maldición" }),
      line({ step: "sumar", value: 2 }),
      line({ step: "fijar", value: 19, sourceName: "Guantes" }),
    ];
    const fields = [strength()];
    expect(numberOf(sheetVariables(fields, [], { lines, recipe }), "fuerza")).toBe(20);
    const { breakdowns } = sheetBreakdowns(fields, [], { lines, recipe });
    const fuerza = breakdowns.fuerza;
    expect(fuerza?.base).toBe(12);
    expect(fuerza?.steps.map((s) => s.key)).toEqual(["fijar", "sumar", "techo"]);
    expect(fuerza?.steps.map((s) => s.after)).toEqual([19, 21, 20]);
    expect(fuerza?.result).toBe(20);
  });

  it("skips the steps without lines", () => {
    const { breakdowns } = sheetBreakdowns([strength()], [], { lines: [line()], recipe });
    expect(breakdowns.fuerza?.steps.map((s) => s.key)).toEqual(["sumar"]);
  });

  it("joins the lines of a step by sum, product, max and min", () => {
    const run = (step: string, values: number[]) => {
      const lines = values.map((value, index) => line({ id: `l${index}`, step, value }));
      const fields = [strength()];
      const { breakdowns } = sheetBreakdowns(fields, [], { lines, recipe });
      return {
        x: breakdowns.fuerza?.steps[0]?.x,
        result: numberOf(sheetVariables(fields, [], { lines, recipe }), "fuerza"),
      };
    };
    expect(run("sumar", [2, 3])).toEqual({ x: 5, result: 17 });
    expect(run("multiplicar", [2, 3])).toEqual({ x: 6, result: 72 });
    expect(run("fijar", [5, 9])).toEqual({ x: 9, result: 9 });
    expect(run("techo", [8, 15])).toEqual({ x: 8, result: 8 });
  });

  it("lets the fields that depend on a number see it already changed", () => {
    const fields = [
      strength(),
      field("mod_fuerza", "number", {}, { formula: "floor((@fuerza - 10) / 2)" }),
    ];
    const all = sheetVariables(fields, [], { lines: [line()], recipe });
    expect(numberOf(all, "fuerza")).toBe(14);
    expect(numberOf(all, "mod_fuerza")).toBe(2);
  });

  it("changes the maximum of a resource and not its current value", () => {
    const fields = [
      field("vida", "resource", { current: 7, max: 10 }, { config: { display: "bar" } }),
    ];
    const all = sheetVariables(fields, [], {
      lines: [line({ target: "vida_max", value: 5 })],
      recipe,
    });
    expect(numberOf(all, "vida_max")).toBe(15);
    expect(numberOf(all, "vida")).toBe(7);
  });

  it("starts from the manual correction when there is one", () => {
    const fields = [strength({ value: { number: 12, override: 18 } })];
    expect(numberOf(sheetVariables(fields, [], { lines: [line()], recipe }), "fuerza")).toBe(20);
  });

  it("keeps a locked target locked and ignores its lines", () => {
    const fields = [strength()];
    const all = sheetVariables(fields, ["fuerza"], { lines: [line()], recipe });
    expect(all.fuerza).toEqual({ ok: true, value: LOCKED });
    expect(sheetBreakdowns(fields, ["fuerza"], { lines: [line()], recipe }).breakdowns.fuerza).toBe(
      undefined,
    );
  });

  it("does not expose the internal variables, and does not overwrite a field named like one", () => {
    const fields = [strength(), field("fuerza_e1", "number", { number: 7 })];
    const all = sheetVariables(fields, [], { lines: [line()], recipe });
    expect(numberOf(all, "fuerza")).toBe(14);
    expect(numberOf(all, "fuerza_e1")).toBe(7);
    expect(Object.keys(all).sort()).toEqual(["fuerza", "fuerza_e1"]);
  });

  it("is the same as before when there are no effects", () => {
    const fields = [strength()];
    expect(sheetVariables(fields, [], { lines: [], recipe })).toEqual(sheetVariables(fields, []));
  });
});

describe("custom recipes", () => {
  const custom = (steps: EffectRecipe["steps"]): EffectRecipe => ({ steps });

  it("applies a percentage of the current value", () => {
    const pct = custom([{ key: "pct", label: "%", join: "sum", formula: "@v * (1 + @x / 100)" }]);
    const fields = [field("dano_base", "number", { number: 50 })];
    const lines = [line({ target: "dano_base", step: "pct", value: 10 })];
    expect(numberOf(sheetVariables(fields, [], { lines, recipe: pct }), "dano_base")).toBeCloseTo(
      55,
    );
  });

  it("applies a division", () => {
    const div = custom([{ key: "dividir", label: "Dividir", join: "product", formula: "@v / @x" }]);
    const fields = [field("peso", "number", { number: 20 })];
    const lines = [line({ target: "peso", step: "dividir", value: 4 })];
    expect(numberOf(sheetVariables(fields, [], { lines, recipe: div }), "peso")).toBe(5);
  });

  it("can use the original value instead of the accumulated one", () => {
    const mixed = custom([
      { key: "sumar", label: "Sumar", join: "sum", formula: "@v + @x" },
      { key: "pct", label: "% del original", join: "sum", formula: "@v + @base * @x / 100" },
    ]);
    const fields = [field("dano_base", "number", { number: 50 })];
    const lines = [
      line({ id: "a", target: "dano_base", step: "sumar", value: 10 }),
      line({ id: "b", target: "dano_base", step: "pct", value: 10 }),
    ];
    expect(numberOf(sheetVariables(fields, [], { lines, recipe: mixed }), "dano_base")).toBe(65);
  });

  it("marks a step that fails, skips it and keeps going", () => {
    const broken = custom([
      { key: "dividir", label: "Dividir", join: "sum", formula: "@v / @x" },
      { key: "sumar", label: "Sumar", join: "sum", formula: "@v + @x" },
    ]);
    const lines = [
      line({ id: "a", step: "dividir", value: 0 }),
      line({ id: "b", step: "sumar", value: 2 }),
    ];
    const fields = [strength()];
    expect(numberOf(sheetVariables(fields, [], { lines, recipe: broken }), "fuerza")).toBe(14);
    const steps = sheetBreakdowns(fields, [], { lines, recipe: broken }).breakdowns.fuerza?.steps;
    expect(steps?.[0]?.error).toEqual(expect.any(String));
    expect(steps?.[0]?.after).toBe(steps?.[0]?.before);
    expect(steps?.[1]?.error).toBeNull();
  });

  it("marks a step whose formula cannot be read", () => {
    const unreadable = custom([{ key: "sumar", label: "Sumar", join: "sum", formula: "@v +" }]);
    const fields = [strength()];
    expect(
      numberOf(sheetVariables(fields, [], { lines: [line()], recipe: unreadable }), "fuerza"),
    ).toBe(12);
    expect(
      sheetBreakdowns(fields, [], { lines: [line()], recipe: unreadable }).breakdowns.fuerza
        ?.steps[0]?.error,
    ).toEqual(expect.any(String));
  });
});

describe("lines that do not apply", () => {
  it("ignores a line with an unknown step, or for a field that does not exist", () => {
    const lines = [
      line({ id: "a", step: "inexistente" }),
      line({ id: "b", target: "nada" }),
      line({ id: "c", active: false }),
    ];
    const fields = [strength()];
    expect(numberOf(sheetVariables(fields, [], { lines, recipe }), "fuerza")).toBe(12);
    const { ignored, breakdowns } = sheetBreakdowns(fields, [], { lines, recipe });
    expect(ignored.map((i) => [i.line.id, i.reason])).toEqual([
      ["a", "no-step"],
      ["b", "no-target"],
    ]);
    expect(breakdowns.fuerza?.steps).toEqual([]);
    expect(breakdowns.fuerza?.ignored.map((i) => i.line.id)).toEqual(["a"]);
  });

  it("shows a hidden origin as null in the breakdown", () => {
    const lines = [
      line({ id: null, sourceKind: null, sourceId: null, sourceName: null, hidden: true }),
    ];
    const { breakdowns } = sheetBreakdowns([strength()], [], { lines, recipe });
    expect(breakdowns.fuerza?.steps[0]?.sources).toEqual([null]);
  });
});

describe("dice", () => {
  const dice = field("dano", "dice", { notation: "D34" });

  it("adds a flat bonus to the notation of a die", () => {
    const run = (value: number) => {
      const lines = [line({ target: "dano", value })];
      const { diceBonus } = sheetBreakdowns([dice], [], { lines, recipe });
      return sheetDiceNotations([dice], diceBonus).dano;
    };
    expect(run(2)).toBe("D34 + 2");
    expect(run(-1)).toBe("D34 - 1");
    expect(run(0)).toBe("D34");
    expect(run(0.1 + 0.2)).toBe("D34 + 0.3");
  });

  it("does not make a dice target a variable", () => {
    expect(sheetVariables([dice], [], { lines: [line({ target: "dano" })], recipe })).toEqual({});
  });
});

describe("effectTargets", () => {
  it("lists numbers, the maximum of resources and dice, and leaves out coins", () => {
    const fields = [
      strength({ label: "Fuerza" }),
      field("oro", "number", { number: 3 }, { config: { coin_value: 100 } }),
      field(
        "vida",
        "resource",
        { current: 1, max: 2 },
        { label: "Vida", config: { display: "bar" } },
      ),
      field("dano", "dice", { notation: "D6" }, { label: "Daño" }),
      field("nota", "text", { text: "" }),
      field("envenenado", "status", { on: false }),
    ];
    expect(effectTargets(fields)).toEqual([
      { key: "fuerza", label: "Fuerza", kind: "number" },
      { key: "vida_max", label: "Vida (máximo)", kind: "resource_max" },
      { key: "dano", label: "Daño", kind: "dice" },
    ]);
  });
});

describe("liveEffectLines", () => {
  const effects = (patch: Partial<SheetEffects> = {}): SheetEffects => ({
    recipe,
    ownRecipe: false,
    lines: [],
    temps: [],
    ...patch,
  });

  it("follows what the player does with an item before the server answers", () => {
    const withLine = effects({ lines: [line({ active: false })] });
    const equipped = liveEffectLines(withLine, {
      fields: [],
      items: [{ id: "i1", equipped: true }],
    });
    expect(equipped[0]?.active).toBe(true);
    const unequipped = liveEffectLines(effects({ lines: [line({ active: true })] }), {
      fields: [],
      items: [{ id: "i1", equipped: false }],
    });
    expect(unequipped[0]?.active).toBe(false);
  });

  it("adds the effects a status brings from the template, while it is on", () => {
    const config = { effects: [{ target: "fuerza", step: "sumar", value: 3 }] };
    const status = (on: boolean) =>
      field("envenenado", "status", { on }, { label: "Envenenado", config });
    const on = liveEffectLines(effects(), { fields: [status(true)], items: [] });
    expect(on).toHaveLength(1);
    expect(on[0]).toMatchObject({
      sourceKind: "status",
      sourceId: "envenenado",
      sourceName: "Envenenado",
      target: "fuerza",
      value: 3,
      active: true,
    });
    expect(liveEffectLines(effects(), { fields: [status(false)], items: [] })[0]?.active).toBe(
      false,
    );
  });

  it("follows the status of a line the player added to the sheet", () => {
    const owned = effects({
      lines: [line({ sourceKind: "status", sourceId: "envenenado", active: false })],
    });
    const state = { fields: [field("envenenado", "status", { on: true })], items: [] };
    expect(liveEffectLines(owned, state)[0]?.active).toBe(true);
  });

  it("does not count an inactive temporary effect, and trusts the server for anonymous lines", () => {
    const temp = line({ sourceKind: "temp", sourceId: "t1", active: true });
    const off = effects({
      lines: [temp],
      temps: [
        { id: "t1", name: "Bendición", durationKind: "rest", roundsLeft: null, isActive: false },
      ],
    });
    expect(liveEffectLines(off, { fields: [], items: [] })[0]?.active).toBe(false);
    const anonymous = effects({
      lines: [line({ id: null, sourceKind: null, sourceId: null, sourceName: null, hidden: true })],
    });
    expect(liveEffectLines(anonymous, { fields: [], items: [] })[0]?.active).toBe(true);
  });
});

describe("resolveSheetEffects", () => {
  const effects = (patch: Partial<SheetEffects> = {}): SheetEffects => ({
    recipe,
    ownRecipe: false,
    lines: [],
    temps: [],
    ...patch,
  });
  const ring = line({ sourceKind: "item", sourceId: "anillo", active: false });
  const tree = (extra: Partial<SheetEffects> = {}) => effects({ lines: [ring], ...extra });

  it("uses the equipped state of the items right now, not the server's", () => {
    const fields = [strength()];
    const off = resolveSheetEffects(fields, [], tree(), [{ id: "anillo", equipped: false }]);
    expect(numberOf(off.variables, "fuerza")).toBe(12);
    const on = resolveSheetEffects(fields, [], tree(), [{ id: "anillo", equipped: true }]);
    expect(numberOf(on.variables, "fuerza")).toBe(14);
    expect(on.breakdowns.fuerza?.result).toBe(14);
    expect(on.lines).toHaveLength(1);
  });

  it("gives the bonus of a dice field so a roll carries it", () => {
    const fields = [field("dano", "dice", { notation: "D34" })];
    const bonus = tree({ lines: [line({ target: "dano", active: true })] });
    const result = resolveSheetEffects(fields, [], bonus, []);
    expect(sheetDiceNotations(fields, result.diceBonus).dano).toBe("D34 + 2");
  });

  it("without effects from the server it still applies the effects of the template's statuses", () => {
    const fields = [
      strength(),
      field(
        "furia",
        "status",
        { on: true },
        { config: { effects: [{ target: "fuerza", step: "sumar", value: 4 }] } },
      ),
    ];
    const result = resolveSheetEffects(fields, [], null, []);
    expect(numberOf(result.variables, "fuerza")).toBe(16);
    expect(result.recipe).toEqual(defaultEffectRecipe());
  });

  it("is the same as the plain variables when there is nothing to apply", () => {
    const fields = [strength(), field("mod", "number", {}, { formula: "@fuerza + 1" })];
    expect(resolveSheetEffects(fields, [], null, []).variables).toEqual(sheetVariables(fields, []));
  });
});

describe("definitionEffectTargets", () => {
  it("lists what an effect can change in a template: numbers, resource maximums and dice, but no coins or disabled modules", () => {
    const definition: SheetDefinition = {
      modules: [
        {
          key: "atributos",
          label: "Atributos",
          group: "stats",
          fields: [
            { key: "fuerza", label: "Fuerza", kind: "number" },
            { key: "vida", label: "Vida", kind: "resource", config: { display: "bar" } },
            { key: "dano", label: "Daño", kind: "dice" },
            { key: "nota", label: "Nota", kind: "text" },
          ],
        },
        {
          key: "economia",
          label: "Economía",
          group: "inventario",
          fields: [{ key: "oro", label: "Oro", kind: "number", config: { coin_value: 1 } }],
        },
        {
          key: "apagado",
          label: "Apagado",
          group: "stats",
          enabled: false,
          fields: [{ key: "luck", label: "Suerte", kind: "number" }],
        },
      ],
    };
    expect(definitionEffectTargets(definition)).toEqual([
      { key: "fuerza", label: "Fuerza", kind: "number" },
      { key: "vida_max", label: "Vida (máximo)", kind: "resource_max" },
      { key: "dano", label: "Daño", kind: "dice" },
    ]);
  });
});

describe("abilities", () => {
  const skin = line({
    id: "p1",
    sourceKind: "ability",
    sourceId: "piel",
    sourceName: "Piel de roca",
    active: false,
  });
  const withSkin = (patch: Partial<SheetEffects> = {}): SheetEffects => ({
    recipe,
    ownRecipe: false,
    lines: [skin],
    temps: [],
    ...patch,
  });

  it("turns a passive ability on and off right away, and the breakdown names it", () => {
    const fields = [strength()];
    const off = resolveSheetEffects(fields, [], withSkin(), [], [{ id: "piel", isActive: false }]);
    expect(numberOf(off.variables, "fuerza")).toBe(12);
    const on = resolveSheetEffects(fields, [], withSkin(), [], [{ id: "piel", isActive: true }]);
    expect(numberOf(on.variables, "fuerza")).toBe(14);
    expect(on.breakdowns.fuerza?.steps[0]?.sources).toEqual(["Piel de roca"]);
    const again = resolveSheetEffects(
      fields,
      [],
      withSkin(),
      [],
      [{ id: "piel", isActive: false }],
    );
    expect(numberOf(again.variables, "fuerza")).toBe(12);
  });

  it("trusts the server when the ability is not in the list it is given", () => {
    const fields = [strength()];
    const server = resolveSheetEffects(
      fields,
      [],
      withSkin({ lines: [{ ...skin, active: true }] }),
      [],
    );
    expect(numberOf(server.variables, "fuerza")).toBe(14);
  });

  it("shows the line of a hidden ability as null in the breakdown", () => {
    const hidden = line({
      id: null,
      sourceKind: null,
      sourceId: null,
      sourceName: null,
      hidden: true,
    });
    const resolved = resolveSheetEffects([strength()], [], withSkin({ lines: [hidden] }), []);
    expect(resolved.breakdowns.fuerza?.steps[0]?.sources).toEqual([null]);
  });
});
