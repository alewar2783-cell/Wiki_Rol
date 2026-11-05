import { evaluateVariables, type VariableDefinition } from "@/engines/formula/variables";
import type { SheetField } from "./variables";

// Las variables de una ficha antes de los efectos: cada campo es una variable (@fuerza) con las
// mismas reglas que las de una página (claves repetidas, 🔒). Lo comparten variables.ts y effects.ts.

export const asNumber = (value: unknown): number | null =>
  typeof value === "number" ? value : null;

/** Una definición por clave: número, fórmula, 🔒 o el problema propio del campo. */
export function baseVariableDefinitions(
  fields: readonly SheetField[],
  locked: readonly string[] = [],
): Record<string, VariableDefinition> {
  const found: [string, VariableDefinition][] = [];
  const numberOrEmpty = (key: string, value: unknown): VariableDefinition => {
    const number = asNumber(value);
    return number === null ? { error: `@${key} no tiene valor.` } : { value: number };
  };
  for (const field of fields) {
    switch (field.kind) {
      case "number": {
        const override = asNumber(field.value.override);
        if (override !== null) found.push([field.key, { value: override }]);
        else if (field.formula) found.push([field.key, { formula: field.formula }]);
        else found.push([field.key, numberOrEmpty(field.key, field.value.number)]);
        break;
      }
      case "resource":
        found.push([field.key, numberOrEmpty(field.key, field.value.current)]);
        found.push([
          `${field.key}_max`,
          field.formula
            ? { formula: field.formula }
            : numberOrEmpty(`${field.key}_max`, field.value.max),
        ]);
        break;
      case "training":
        found.push([field.key, numberOrEmpty(field.key, field.value.current)]);
        break;
      case "checkbox":
        found.push([field.key, { value: field.value.checked === true ? 1 : 0 }]);
        break;
      case "status":
        found.push([field.key, { value: field.value.on === true ? 1 : 0 }]);
        break;
      case "text":
      case "dice":
      case "slot":
        break;
    }
  }

  const definitions: Record<string, VariableDefinition> = {};
  const seen = new Set<string>();
  for (const [key, definition] of found) {
    definitions[key] = seen.has(key)
      ? { error: `Hay dos variables @${key}: cambia la clave de una.` }
      : definition;
    seen.add(key);
  }
  for (const key of locked) definitions[key] = { locked: true };
  return definitions;
}

/** Calcula las variables sin efectos (lo de siempre). */
export function plainVariables(fields: readonly SheetField[], locked: readonly string[] = []) {
  return evaluateVariables(baseVariableDefinitions(fields, locked));
}
