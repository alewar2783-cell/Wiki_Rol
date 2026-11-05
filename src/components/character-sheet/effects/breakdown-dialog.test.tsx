import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { es } from "@/i18n/es";
import type { Breakdown, EffectLine } from "@/lib/sheets/effects";
import { BreakdownDialog } from "./breakdown-dialog";
import { EffectMark } from "./effect-mark";

const t = es.effects.breakdown;
const noop = () => undefined;

const strength: Breakdown = {
  key: "fuerza",
  label: "Fuerza",
  base: 12,
  steps: [
    {
      key: "fijar",
      label: "Fijar",
      x: 19,
      before: 12,
      after: 19,
      sources: ["Guantes"],
      error: null,
    },
    { key: "sumar", label: "Sumar", x: 2, before: 19, after: 21, sources: ["Anillo"], error: null },
    {
      key: "techo",
      label: "Techo",
      x: 20,
      before: 21,
      after: 20,
      sources: ["Maldición"],
      error: null,
    },
  ],
  result: 20,
  ignored: [],
};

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

const render = (breakdown: Breakdown) =>
  renderToStaticMarkup(<BreakdownDialog breakdown={breakdown} onClose={noop} />);

describe("BreakdownDialog", () => {
  it("is a dialog that shows the base, every step and the result", () => {
    const html = render(strength);
    expect(html).toContain('role="dialog"');
    expect(html).toContain(t.title("Fuerza"));
    for (const word of ["Fijar", "Sumar", "Techo", "Guantes", "Anillo", "Maldición"]) {
      expect(html).toContain(word);
    }
    expect(html).toContain(t.base);
    expect(html).toContain(">12<");
    expect(html).toContain(">20<");
    expect(html).toContain(t.result);
  });

  it("is a sheet from the bottom on a phone", () => {
    const html = render(strength);
    expect(html).toContain("items-end");
    expect(html).toContain("md:items-center");
  });

  it("calls a hidden origin «Efecto oculto» and never shows a name for it", () => {
    const hidden: Breakdown = {
      ...strength,
      steps: [{ ...strength.steps[1]!, sources: [null, "Anillo"] }],
      ignored: [{ line: line({ sourceName: null, id: null, hidden: true }), reason: "no-step" }],
    };
    const html = render(hidden);
    expect(html).toContain(t.hiddenSource);
    expect(html).not.toContain("Secreto");
  });

  it("shows the problem of a step that could not be applied", () => {
    const broken: Breakdown = {
      ...strength,
      steps: [{ ...strength.steps[1]!, error: "División entre cero" }],
    };
    const html = render(broken);
    expect(html).toContain(t.stepError);
    expect(html).toContain("División entre cero");
  });

  it("explains the lines that were left out", () => {
    const html = render({
      ...strength,
      ignored: [
        { line: line({ step: "inventado" }), reason: "no-step" },
        { line: line({ target: "nada" }), reason: "no-target" },
      ],
    });
    expect(html).toContain(t.ignoredTitle);
    expect(html).toContain(t.noStep);
    expect(html).toContain(t.noTarget);
  });

  it("writes numbers the way the sheet does: comma decimals, no floating-point noise", () => {
    const html = render({
      ...strength,
      base: 0.1 + 0.2,
      result: 1.5,
      steps: [{ ...strength.steps[1]!, x: 1.5, before: 0.1 + 0.2, after: 1.5 }],
    });
    expect(html).toContain(">0,3<");
    expect(html).toContain(">1,5<");
  });
});

describe("EffectMark", () => {
  const mark = (breakdown: Breakdown) =>
    renderToStaticMarkup(<EffectMark breakdown={breakdown} onOpen={noop} />);

  it("points up when the effects raise the number and down when they lower it", () => {
    expect(mark(strength)).toContain("▲");
    expect(mark({ ...strength, result: 5 })).toContain("▼");
  });

  it("is a button that says what it opens", () => {
    const html = mark(strength);
    expect(html).toContain("<button");
    expect(html).toContain(t.open("Fuerza"));
  });

  it("is a dot when the effects cancel out, and says nothing when there are no lines", () => {
    expect(mark({ ...strength, result: 12 })).toContain("•");
    expect(mark({ ...strength, steps: [], ignored: [], result: 12 })).toBe("");
  });

  it("still shows up when every line was left out, so the reason can be read", () => {
    const html = mark({
      ...strength,
      steps: [],
      result: 12,
      ignored: [{ line: line({ step: "inventado" }), reason: "no-step" }],
    });
    expect(html).toContain("<button");
  });
});
