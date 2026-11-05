import { uniqueKey } from "@/lib/sheet/sheet";
import {
  defaultEffectRecipe,
  type EffectRecipe,
  type EffectStep,
  effectRecipeSchema,
  MAX_EFFECT_STEPS,
  probeStep,
} from "@/lib/sheets/effects-recipe";
import { effectNumberText } from "@/lib/sheets/effects";
import type { EffectOutcome } from "@/server/actions/effects";

// La lógica del editor de la receta, sin React.

/** Mueve un paso de lugar; fuera de la lista no hace nada. */
export function moveStep(recipe: EffectRecipe, from: number, to: number): EffectRecipe {
  if (
    from === to ||
    from < 0 ||
    to < 0 ||
    from >= recipe.steps.length ||
    to >= recipe.steps.length
  ) {
    return recipe;
  }
  const steps = [...recipe.steps];
  const [step] = steps.splice(from, 1);
  if (step) steps.splice(to, 0, step);
  return { steps };
}

/** Un paso nuevo al final: su clave sale del nombre y no se repite. Hasta 12 pasos. */
export function addStep(recipe: EffectRecipe, label: string): EffectRecipe {
  if (recipe.steps.length >= MAX_EFFECT_STEPS) return recipe;
  const key = uniqueKey(
    label,
    recipe.steps.map((step) => step.key),
  ).slice(0, 30);
  return {
    steps: [...recipe.steps, { key, label, join: "sum", formula: "@v + @x" }],
  };
}

/** Cambia un paso. La clave no se cambia: los renglones de efecto la usan para decir de qué tipo son. */
export function updateStep(
  recipe: EffectRecipe,
  index: number,
  patch: Partial<Omit<EffectStep, "key">>,
): EffectRecipe {
  return { steps: recipe.steps.map((step, at) => (at === index ? { ...step, ...patch } : step)) };
}

/** Quita un paso; la receta no puede quedar vacía. */
export function removeStep(recipe: EffectRecipe, index: number): EffectRecipe {
  if (recipe.steps.length <= 1) return recipe;
  return { steps: recipe.steps.filter((_, at) => at !== index) };
}

/** La receta de fábrica, una copia nueva. */
export function restoreFactory(): EffectRecipe {
  return defaultEffectRecipe();
}

/** El resultado de un paso con valores de ejemplo, escrito como en la ficha. */
export function probeText(
  step: EffectStep,
  input: { v: number; base: number; x: number },
): { ok: true; text: string } | { ok: false; message: string } {
  const result = probeStep(step, input);
  return result.ok
    ? { ok: true, text: effectNumberText(result.value) }
    : { ok: false, message: result.message };
}

/** Comprueba la receta antes de mandarla: una fórmula que no se puede leer no se guarda. */
export async function saveRecipe(
  recipe: EffectRecipe,
  onSave: (recipe: EffectRecipe) => Promise<EffectOutcome>,
): Promise<EffectOutcome> {
  const parsed = effectRecipeSchema.safeParse(recipe);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    const step =
      first && typeof first.path[1] === "number" ? recipe.steps[first.path[1]] : undefined;
    return {
      ok: false,
      error: step
        ? `${step.label}: ${first?.message}`
        : (first?.message ?? "La receta no es válida."),
    };
  }
  return onSave(parsed.data);
}
