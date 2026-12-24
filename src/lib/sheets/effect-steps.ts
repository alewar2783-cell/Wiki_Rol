import { parseFormula, variablesOf } from "@/engines/formula/parse";

// Los pasos de la receta de efectos, sin nada más: lo que hace falta para calcular una ficha. Va aparte de effects-recipe.ts
// (que comprueba la forma con zod) porque también lo usa la app sin conexión (src/sin-conexion), que tiene que ser chica.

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
