import { evaluate, LOCKED, type Locked } from "./evaluate";
import { fail, type FormulaError, ok, parseFormula, type Result, variablesOf } from "./parse";

// Variables de una página (SHEET-03, SHEET-05): cada propiedad numérica, contador o barra es
// una variable (@fuerza), y una variable puede ser una fórmula que usa otras. Aquí se calculan
// todas en el orden correcto y se detectan los ciclos (@a usa @b y @b usa @a).

/**
 * Una variable de la página: un número, una fórmula, oculta para quien mira (🔒) o con un
 * problema propio (una propiedad vacía, una clave repetida…), que se muestra tal cual.
 */
export type VariableDefinition =
  { value: number } | { formula: string } | { locked: true } | { error: string };

export type VariableResult =
  { ok: true; value: number } | { ok: true; value: Locked } | { ok: false; error: FormulaError };

/** Calcula todas las variables de una página. Las claves ya están normalizadas (fuerza). */
export function evaluateVariables(
  definitions: Record<string, VariableDefinition>,
): Record<string, VariableResult> {
  const results: Record<string, VariableResult> = {};
  const visiting = new Set<string>();

  const resolve = (key: string, path: string[]): VariableResult | undefined => {
    const known = results[key];
    if (known) return known;
    const definition = definitions[key];
    if (!definition) return undefined;
    if ("value" in definition) return (results[key] = ok(definition.value));
    if ("locked" in definition) return (results[key] = ok(LOCKED));
    if ("error" in definition) return (results[key] = fail("variable", definition.error));

    if (visiting.has(key)) {
      const cycle = [...path.slice(path.indexOf(key)), key].map((name) => `@${name}`).join(" → ");
      return fail("cycle", `Referencia circular: ${cycle}.`);
    }
    const parsed = parseFormula(definition.formula);
    if (!parsed.ok) return (results[key] = parsed);

    visiting.add(key);
    let problem: VariableResult | null = null;
    for (const name of variablesOf(parsed.value)) {
      const dependency = resolve(name, [...path, key]);
      if (dependency && !dependency.ok) {
        problem = passesThrough(dependency.error)
          ? dependency
          : fail("dependency", `Usa @${name}, que tiene un error.`);
        break;
      }
    }
    visiting.delete(key);
    if (problem) return (results[key] = problem);

    return (results[key] = evaluate(parsed.value, {
      variable: (name) => {
        const value = resolve(name, [...path, key]);
        return value?.ok ? value.value : undefined;
      },
    }));
  };

  for (const key of Object.keys(definitions)) resolve(key, []);
  return results;
}

/** Un ciclo o un problema de la variable se explica igual en quien la usa ("@vida no tiene valor."). */
const passesThrough = (error: FormulaError) => error.code === "cycle" || error.code === "variable";

/** Calcula una fórmula suelta (un bloque de fórmula) con las variables ya calculadas. */
export function evaluateWith(
  formula: string,
  variables: Record<string, VariableResult>,
): Result<number | Locked> {
  const parsed = parseFormula(formula);
  if (!parsed.ok) return parsed;
  for (const name of variablesOf(parsed.value)) {
    const value = variables[name];
    if (value && !value.ok) {
      return passesThrough(value.error)
        ? value
        : fail("dependency", `Usa @${name}, que tiene un error.`);
    }
  }
  return evaluate(parsed.value, {
    variable: (name) => {
      const value = variables[name];
      return value?.ok ? value.value : undefined;
    },
  });
}
