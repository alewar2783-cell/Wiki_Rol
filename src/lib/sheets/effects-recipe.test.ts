import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  defaultEffectRecipe,
  effectRecipeSchema,
  probeStep,
  stepFormulaProblem,
  type EffectStep,
} from "./effects-recipe";

const step = (patch: Partial<EffectStep> = {}): EffectStep => ({
  key: "sumar",
  label: "Sumar",
  join: "sum",
  formula: "@v + @x",
  ...patch,
});

describe("defaultEffectRecipe", () => {
  it("passes the schema and has the five factory steps in order", () => {
    const recipe = defaultEffectRecipe();
    expect(effectRecipeSchema.safeParse(recipe).success).toBe(true);
    expect(recipe.steps.map((s) => s.key)).toEqual([
      "fijar",
      "multiplicar",
      "sumar",
      "piso",
      "techo",
    ]);
  });

  it("is the same as default_effect_recipe() in the database", () => {
    const sql = readFileSync("supabase/migrations/20261114120000_effect_recipes.sql", "utf8");
    const json = /\$json\$([\s\S]*?)\$json\$/.exec(sql)?.[1] ?? "";
    expect(JSON.parse(json)).toEqual(defaultEffectRecipe());
  });

  it("returns a fresh copy every time", () => {
    const first = defaultEffectRecipe();
    first.steps.pop();
    expect(defaultEffectRecipe().steps).toHaveLength(5);
  });
});

describe("effectRecipeSchema", () => {
  const many = (count: number) =>
    Array.from({ length: count }, (_, index) => step({ key: `paso_${index}` }));

  it("accepts between 1 and 12 steps and rejects 0 and 13", () => {
    expect(effectRecipeSchema.safeParse({ steps: many(1) }).success).toBe(true);
    expect(effectRecipeSchema.safeParse({ steps: many(12) }).success).toBe(true);
    expect(effectRecipeSchema.safeParse({ steps: [] }).success).toBe(false);
    expect(effectRecipeSchema.safeParse({ steps: many(13) }).success).toBe(false);
  });

  it("rejects repeated keys and keys with capitals or spaces", () => {
    expect(effectRecipeSchema.safeParse({ steps: [step(), step()] }).success).toBe(false);
    expect(effectRecipeSchema.safeParse({ steps: [step({ key: "Sumar" })] }).success).toBe(false);
    expect(effectRecipeSchema.safeParse({ steps: [step({ key: "a b" })] }).success).toBe(false);
  });

  it("rejects an unknown join and a formula of 201 characters", () => {
    expect(
      effectRecipeSchema.safeParse({ steps: [step({ join: "avg" as EffectStep["join"] })] })
        .success,
    ).toBe(false);
    const long = "@v + ".padEnd(201, "1");
    expect(long).toHaveLength(201);
    expect(effectRecipeSchema.safeParse({ steps: [step({ formula: long })] }).success).toBe(false);
  });

  it("rejects a formula that cannot be read or uses other variables", () => {
    expect(effectRecipeSchema.safeParse({ steps: [step({ formula: "@v +" })] }).success).toBe(
      false,
    );
    expect(
      effectRecipeSchema.safeParse({ steps: [step({ formula: "@v + @fuerza" })] }).success,
    ).toBe(false);
  });
});

describe("stepFormulaProblem", () => {
  it("is null for a valid formula", () => {
    expect(stepFormulaProblem("max(@v, @x) + @base * 0")).toBeNull();
  });

  it("says only @v, @base and @x are allowed", () => {
    expect(stepFormulaProblem("@v + @fuerza")).toMatch(/@v.*@base.*@x/);
  });

  it("reports a formula that cannot be read", () => {
    expect(stepFormulaProblem("@v +")).toEqual(expect.any(String));
  });
});

describe("probeStep", () => {
  it("applies a percentage formula", () => {
    expect(probeStep(step({ formula: "@v * (1 + @x / 100)" }), { v: 12, base: 12, x: 25 })).toEqual(
      { ok: true, value: 15 },
    );
  });

  it("reports a division by zero", () => {
    const result = probeStep(step({ formula: "@v / @x" }), { v: 12, base: 12, x: 0 });
    expect(result.ok).toBe(false);
  });

  it("reports a formula that cannot be read", () => {
    expect(probeStep(step({ formula: "@v +" }), { v: 1, base: 1, x: 1 }).ok).toBe(false);
  });
});
