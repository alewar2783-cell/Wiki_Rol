import { LOCKED } from "@/engines/formula/evaluate";
import type { VariableResult } from "@/engines/formula/variables";
import type { SheetField } from "./variables";

/**
 * El máximo de cada recurso ya calculado (con su fórmula y los efectos): la base lo usa para saber hasta
 * dónde puede bajar una barra que «puede quedar en negativo» (1 − máximo). Lo bloqueado y los errores no van.
 */
export function resourceMaxes(
  fields: readonly SheetField[],
  variables: Record<string, VariableResult>,
): Record<string, number> {
  const maxes: Record<string, number> = {};
  for (const field of fields) {
    if (field.kind !== "resource") continue;
    const result = variables[`${field.key}_max`];
    if (result?.ok && result.value !== LOCKED && typeof result.value === "number") {
      maxes[field.key] = result.value;
    }
  }
  return maxes;
}
