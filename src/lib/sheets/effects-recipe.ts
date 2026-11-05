import { z } from "zod";
import { evaluate } from "@/engines/formula/evaluate";
import { parseFormula, variablesOf } from "@/engines/formula/parse";

// La receta de efectos (FM parte 3): una lista ordenada de pasos. Cada paso junta los renglones de
// su tipo en un solo número (@x) y dice cómo cambia el valor (@v). La base comprueba la forma
// (effect_recipe_is_valid); la fórmula se lee aquí, porque el motor es de TypeScript.

export const effectJoins = ["sum", "product", "max", "min"] as const;
export type EffectJoin = (typeof effectJoins)[number];

export type EffectStep = { key: string; label: string; join: EffectJoin; formula: string };
export type EffectRecipe = { steps: EffectStep[] };

export const MAX_EFFECT_STEPS = 12;
export const MAX_STEP_FORMULA = 200;
/** Lo único que una fórmula de paso puede usar. */
const STEP_VARIABLES = ["v", "base", "x"];

/** Qué está mal en la fórmula de un paso, o null si se puede usar. */
export function stepFormulaProblem(formula: string): string | null {
  if (formula.length > MAX_STEP_FORMULA) {
    return `La fórmula es demasiado larga (máximo ${MAX_STEP_FORMULA} letras).`;
  }
  const parsed = parseFormula(formula);
  if (!parsed.ok) return parsed.error.message;
  const other = variablesOf(parsed.value).find((name) => !STEP_VARIABLES.includes(name));
  return other ? `Un paso solo puede usar @v, @base y @x (usa @${other}).` : null;
}

const stepSchema = z
  .strictObject({
    key: z.string().regex(/^[a-z0-9_]{1,30}$/, "Solo minúsculas, números y guion bajo."),
    label: z.string().trim().min(1, "Falta el nombre.").max(40),
    join: z.enum(effectJoins),
    formula: z.string().max(MAX_STEP_FORMULA),
  })
  .superRefine((step, context) => {
    const problem = stepFormulaProblem(step.formula);
    if (problem) context.addIssue({ code: "custom", path: ["formula"], message: problem });
  });

export const effectRecipeSchema = z
  .strictObject({ steps: z.array(stepSchema).min(1).max(MAX_EFFECT_STEPS) })
  .superRefine((recipe, context) => {
    const seen = new Set<string>();
    recipe.steps.forEach((step, index) => {
      if (seen.has(step.key)) {
        context.addIssue({
          code: "custom",
          path: ["steps", index, "key"],
          message: `Hay dos pasos con la clave ${step.key}.`,
        });
      }
      seen.add(step.key);
    });
  });

/** La receta de fábrica. En la base la define default_effect_recipe(): tienen que ser iguales. */
export function defaultEffectRecipe(): EffectRecipe {
  return {
    steps: [
      { key: "fijar", label: "Fijar", join: "max", formula: "@x" },
      { key: "multiplicar", label: "Multiplicar", join: "product", formula: "@v * @x" },
      { key: "sumar", label: "Sumar", join: "sum", formula: "@v + @x" },
      { key: "piso", label: "Piso", join: "max", formula: "max(@v, @x)" },
      { key: "techo", label: "Techo", join: "min", formula: "min(@v, @x)" },
    ],
  };
}

/** Prueba un paso con valores de ejemplo (el probador del editor y el cálculo usan lo mismo). */
export function probeStep(
  step: EffectStep,
  input: { v: number; base: number; x: number },
): { ok: true; value: number } | { ok: false; message: string } {
  const problem = stepFormulaProblem(step.formula);
  if (problem) return { ok: false, message: problem };
  const parsed = parseFormula(step.formula);
  if (!parsed.ok) return { ok: false, message: parsed.error.message };
  const result = evaluate(parsed.value, {
    variable: (name) => (name === "v" || name === "base" || name === "x" ? input[name] : undefined),
  });
  if (!result.ok) return { ok: false, message: result.error.message };
  if (typeof result.value !== "number") return { ok: false, message: "No se pudo calcular." };
  return { ok: true, value: result.value };
}
