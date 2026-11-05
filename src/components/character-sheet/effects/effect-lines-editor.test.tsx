import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { es } from "@/i18n/es";
import type { EffectTarget } from "@/lib/sheets/effects";
import { defaultEffectRecipe } from "@/lib/sheets/effects-recipe";
import { EffectLinesEditor } from "./effect-lines-editor";
import {
  type EditableLine,
  commitNewLine,
  itemHasEffects,
  parseEffectValue,
  rowProblems,
  saveInputs,
  valueFieldText,
  visibleLines,
} from "./effect-lines-model";

const t = es.effects.editor;
const recipe = defaultEffectRecipe();
const targets: EffectTarget[] = [
  { key: "fuerza", label: "FUE", kind: "number" },
  { key: "vida_max", label: "Vida (máximo)", kind: "resource_max" },
];
const line = (patch: Partial<EditableLine> = {}): EditableLine => ({
  id: "l1",
  target: "fuerza",
  step: "sumar",
  value: 2,
  hidden: false,
  ...patch,
});

const render = (props: Partial<Parameters<typeof EffectLinesEditor>[0]> = {}) =>
  renderToStaticMarkup(
    <EffectLinesEditor
      lines={[line()]}
      targets={targets}
      recipe={recipe}
      canHide={false}
      readOnly={false}
      onSave={vi.fn()}
      {...props}
    />,
  );

describe("parseEffectValue", () => {
  it("accepts numbers with a decimal comma or point", () => {
    expect(parseEffectValue("2")).toEqual({ ok: true, value: 2 });
    expect(parseEffectValue("-1,5")).toEqual({ ok: true, value: -1.5 });
    expect(parseEffectValue("0.5")).toEqual({ ok: true, value: 0.5 });
  });

  it.each(["abc", "", "  ", "1000001", "-1000001", "1e3"])("rejects %j", (text) => {
    expect(parseEffectValue(text)).toEqual({ ok: false });
  });

  it("accepts the limits themselves", () => {
    expect(parseEffectValue("1000000")).toEqual({ ok: true, value: 1_000_000 });
    expect(parseEffectValue("-1000000")).toEqual({ ok: true, value: -1_000_000 });
  });
});

describe("commitNewLine", () => {
  it("adds «FUE · Sumar · 2» to what was there and hands it to onSave", () => {
    const result = commitNewLine([line({ target: "vida_max", value: 5 })], {
      target: "fuerza",
      step: "sumar",
      valueText: "2",
    });
    expect(result).toEqual({
      ok: true,
      lines: [
        { id: "l1", target: "vida_max", step: "sumar", value: 5, hidden: false },
        { id: null, target: "fuerza", step: "sumar", value: 2, hidden: false },
      ],
    });
  });

  it("does not add a line with a value that is not a number or is out of range", () => {
    for (const valueText of ["abc", "1000001", ""]) {
      expect(commitNewLine([], { target: "fuerza", step: "sumar", valueText })).toEqual({
        ok: false,
        error: t.invalidValue,
      });
    }
  });

  it("does not add a 21st line", () => {
    const full = Array.from({ length: 20 }, () => line());
    expect(commitNewLine(full, { target: "fuerza", step: "sumar", valueText: "1" })).toEqual({
      ok: false,
      error: t.tooMany,
    });
  });
});

describe("saveInputs", () => {
  it("sends the hidden mark only when the person can hide", () => {
    const lines = [line({ hidden: true })];
    expect(saveInputs(lines, true)).toEqual([
      { target: "fuerza", step: "sumar", value: 2, hidden: true },
    ]);
    expect(saveInputs(lines, false)).toEqual([{ target: "fuerza", step: "sumar", value: 2 }]);
  });
});

describe("visibleLines", () => {
  it("leaves out the lines that arrive anonymous (the GM hid their origin)", () => {
    const anonymous = line({ id: null, target: "vida_max" });
    expect(visibleLines([line(), anonymous])).toEqual([line()]);
  });
});

describe("rowProblems", () => {
  it("flags a target or a step that no longer exists", () => {
    expect(rowProblems(line(), targets, recipe)).toEqual({ target: false, step: false });
    expect(rowProblems(line({ target: "agilidad" }), targets, recipe).target).toBe(true);
    expect(rowProblems(line({ step: "dividir" }), targets, recipe).step).toBe(true);
  });
});

describe("valueFieldText", () => {
  it("keeps what is being typed when a live notice brings a new value", () => {
    expect(valueFieldText(true, "12", 5)).toBe("12");
    expect(valueFieldText(false, "12", 5)).toBe("5");
    expect(valueFieldText(false, "", 1.5)).toBe("1,5");
  });
});

describe("itemHasEffects", () => {
  it("is true only for lines whose origin is that item", () => {
    const lines = [
      { sourceKind: "item" as const, sourceId: "a" },
      { sourceKind: "status" as const, sourceId: "b" },
      { sourceKind: null, sourceId: null },
    ];
    expect(itemHasEffects(lines, "a")).toBe(true);
    expect(itemHasEffects(lines, "b")).toBe(false);
    expect(itemHasEffects(lines, "c")).toBe(false);
  });
});

describe("EffectLinesEditor", () => {
  it("lists the lines with their target, type and value", () => {
    const html = render();
    expect(html).toContain("FUE");
    expect(html).toContain("Sumar");
    expect(html).toContain('value="2"');
    expect(html).toContain(t.add);
  });

  it("shows «Oculto» only to someone who can hide", () => {
    expect(render({ canHide: false })).not.toContain(t.hidden);
    expect(render({ canHide: true })).toContain(t.hidden);
  });

  it("shows a line whose target no longer exists with a warning, and lets it be removed", () => {
    const html = render({ lines: [line({ target: "agilidad" })] });
    expect(html).toContain("agilidad");
    expect(html).toContain(t.missingTarget);
    expect(html).toContain(t.remove("agilidad"));
  });

  it("does not show anonymous lines", () => {
    const html = render({ lines: [line({ id: null, target: "vida_max", value: 77 })] });
    expect(html).not.toContain("77");
    expect(html).toContain(t.none);
  });

  it("is a plain list, with no inputs, when it is read-only", () => {
    const html = render({ readOnly: true });
    expect(html).not.toContain("<input");
    expect(html).not.toContain("<select");
    expect(html).not.toContain(t.add);
    expect(html).toContain("FUE");
  });
});
