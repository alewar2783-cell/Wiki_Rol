import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { es } from "@/i18n/es";
import { defaultEffectRecipe, type EffectRecipe } from "@/lib/sheets/effects-recipe";
import { RecipeEditor } from "./recipe-editor";
import {
  addStep,
  moveStep,
  probeText,
  removeStep,
  restoreFactory,
  saveRecipe,
  updateStep,
} from "./recipe-model";

const t = es.effects.recipe;
const percent: EffectRecipe = {
  steps: [{ key: "porcentaje", label: "Porcentaje", join: "sum", formula: "@v * (1 + @x / 100)" }],
};

describe("probeText", () => {
  it("gives 15 for @v * (1 + @x / 100) with 12 and 25", () => {
    expect(probeText(percent.steps[0]!, { v: 12, base: 12, x: 25 })).toEqual({
      ok: true,
      text: "15",
    });
  });

  it("shows the error of @v / @x when x is 0", () => {
    const step = { ...percent.steps[0]!, formula: "@v / @x" };
    const result = probeText(step, { v: 12, base: 12, x: 0 });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message.length).toBeGreaterThan(0);
  });

  it("writes the result the way the sheet does (decimal comma)", () => {
    const step = { ...percent.steps[0]!, formula: "@v / 8" };
    expect(probeText(step, { v: 12, base: 12, x: 0 })).toEqual({ ok: true, text: "1,5" });
  });
});

describe("saveRecipe", () => {
  it("does not call onSave and says why when a formula uses @fuerza", async () => {
    const onSave = vi.fn();
    const bad = { steps: [{ ...percent.steps[0]!, formula: "@v + @fuerza" }] };
    const outcome = await saveRecipe(bad, onSave);
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) expect(outcome.error).toContain("@fuerza");
    expect(onSave).not.toHaveBeenCalled();
  });

  it("does not call onSave for a formula that cannot be read", async () => {
    const onSave = vi.fn();
    const outcome = await saveRecipe(
      { steps: [{ ...percent.steps[0]!, formula: "@v +" }] },
      onSave,
    );
    expect(outcome.ok).toBe(false);
    expect(onSave).not.toHaveBeenCalled();
  });

  it("sends the recipe in the order it was left in", async () => {
    const onSave = vi.fn().mockResolvedValue({ ok: true });
    const recipe = defaultEffectRecipe();
    const moved = moveStep(recipe, 2, 0);
    await saveRecipe(moved, onSave);
    expect(onSave).toHaveBeenCalledTimes(1);
    const sent = onSave.mock.calls[0]![0] as EffectRecipe;
    expect(sent.steps.map((step) => step.key)).toEqual([
      "sumar",
      "fijar",
      "multiplicar",
      "piso",
      "techo",
    ]);
  });

  it("returns what the server answered", async () => {
    const onSave = vi.fn().mockResolvedValue({ ok: false, error: "No eres el GM" });
    expect(await saveRecipe(percent, onSave)).toEqual({ ok: false, error: "No eres el GM" });
  });
});

describe("steps", () => {
  it("moving a step up changes the order, and moving the first up or the last down does nothing", () => {
    const recipe = defaultEffectRecipe();
    expect(
      moveStep(recipe, 1, 0)
        .steps.map((s) => s.key)
        .slice(0, 2),
    ).toEqual(["multiplicar", "fijar"]);
    expect(moveStep(recipe, 0, -1)).toEqual(recipe);
    expect(moveStep(recipe, 4, 5)).toEqual(recipe);
  });

  it("a new step gets a key from its name that no other step has, and never beyond 12 steps", () => {
    const added = addStep(defaultEffectRecipe(), "Sumar");
    expect(added.steps.at(-1)?.key).toBe("sumar_2");
    let full = defaultEffectRecipe();
    for (let n = 0; n < 12; n += 1) full = addStep(full, `Extra ${n}`);
    expect(full.steps).toHaveLength(12);
  });

  it("keeps the key when the name changes, and never leaves the recipe empty", () => {
    const renamed = updateStep(defaultEffectRecipe(), 0, { label: "Fijar a" });
    expect(renamed.steps[0]).toMatchObject({ key: "fijar", label: "Fijar a" });
    expect(removeStep(percent, 0)).toEqual(percent);
    expect(removeStep(defaultEffectRecipe(), 0).steps).toHaveLength(4);
  });

  it("«Restaurar la de fábrica» goes back to the factory recipe", () => {
    expect(restoreFactory()).toEqual(defaultEffectRecipe());
    expect(restoreFactory()).not.toBe(restoreFactory());
  });
});

describe("RecipeEditor", () => {
  const render = (props: Partial<Parameters<typeof RecipeEditor>[0]> = {}) =>
    renderToStaticMarkup(
      <RecipeEditor recipe={defaultEffectRecipe()} scope="world" onSave={vi.fn()} {...props} />,
    );

  it("lists every step with its name, how lines are joined and its formula", () => {
    const html = render();
    for (const label of ["Fijar", "Multiplicar", "Sumar", "Piso", "Techo"]) {
      expect(html).toContain(label);
    }
    expect(html).toContain("@v * @x");
    expect(html).toContain(t.restoreFactory);
  });

  it("shows the result of the probe for each step", () => {
    const html = render({ recipe: percent });
    expect(html).toContain(">15<");
  });

  it("offers «Volver a la del mundo» only on a sheet that has its own recipe", () => {
    expect(render({ scope: "world" })).not.toContain(t.backToWorld);
    expect(render({ scope: "sheet" })).not.toContain(t.backToWorld);
    expect(render({ scope: "sheet", onReset: vi.fn() })).toContain(t.backToWorld);
  });

  it("explains the scope it edits", () => {
    expect(render({ scope: "world" })).toContain(t.worldHint);
    expect(render({ scope: "sheet" })).toContain(t.sheetHint);
  });
});
