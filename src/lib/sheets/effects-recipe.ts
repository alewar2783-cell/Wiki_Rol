import { z } from "zod";
import { evaluate } from "@/engines/formula/evaluate";
import { parseFormula } from "@/engines/formula/parse";
import {
  effectJoins,
  type EffectStep,
  MAX_EFFECT_STEPS,
  MAX_STEP_FORMULA,
  stepFormulaProblem,
} from "./effect-steps";

// La receta de efectos (FM parte 3): una lista ordenada de pasos. Cada paso junta los renglones de
// su tipo en un solo número (@x) y dice cómo cambia el valor (@v). La base comprueba la forma
// (effect_recipe_is_valid); la fórmula se lee aquí, porque el motor es de TypeScript.

export * from "./effect-steps";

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
