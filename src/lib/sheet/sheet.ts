import type { Locked } from "@/engines/formula/evaluate";
import { type Result, variableKey } from "@/engines/formula/parse";
import {
  evaluateVariables,
  evaluateWith,
  type VariableDefinition,
  type VariableResult,
} from "@/engines/formula/variables";
import { es } from "@/i18n/es";
import { blockContentSchemas, type progressColors } from "@/lib/blocks/schema";
import type { PropertyType } from "@/lib/infobox/schema";

// Bloques de ficha (F5.2, SHEET-02..05): leer su contenido con valores por defecto, mover un
// contador sin salirse de sus límites y reunir las variables de una página (SHEET-03).

export type Counter = {
  key: string;
  label: string;
  value: number;
  min: number | null;
  max: number | null;
  step: number;
};
export type Progress = {
  key: string;
  label: string;
  value: number;
  max: number;
  maxFormula: string;
  color: (typeof progressColors)[number];
};
export type StatusItem = { key: string; label: string; on: boolean };
export type Formula = { key: string; label: string; expression: string };

export const sheetBlockTypes = ["counter", "progress", "status_list", "formula"] as const;
export type SheetBlockType = (typeof sheetBlockTypes)[number];

export function isSheetBlock(type: string): type is SheetBlockType {
  return (sheetBlockTypes as readonly string[]).includes(type);
}

type Content = Record<string, unknown>;
const parsed = <T extends SheetBlockType>(type: T, content: Content) => {
  const result = blockContentSchemas[type].safeParse(content);
  return result.success ? result.data : {};
};

export function counterOf(content: Content): Counter {
  const data = parsed("counter", content) as Partial<Record<keyof Counter, unknown>>;
  return {
    key: typeof data.key === "string" ? data.key : "",
    label: typeof data.label === "string" ? data.label : "",
    value: typeof data.value === "number" ? data.value : 0,
    min: typeof data.min === "number" ? data.min : null,
    max: typeof data.max === "number" ? data.max : null,
    step: typeof data.step === "number" ? data.step : 1,
  };
}

export function progressOf(content: Content): Progress {
  const data = parsed("progress", content) as Content;
  return {
    key: typeof data.key === "string" ? data.key : "",
    label: typeof data.label === "string" ? data.label : "",
    value: typeof data.value === "number" ? data.value : 0,
    max: typeof data.max === "number" ? data.max : 10,
    maxFormula: typeof data.max_formula === "string" ? data.max_formula : "",
    color: (data.color as Progress["color"] | undefined) ?? "red",
  };
}

export function statusItemsOf(content: Content): StatusItem[] {
  const data = parsed("status_list", content) as { items?: StatusItem[] };
  return data.items ?? [];
}

export function formulaOf(content: Content): Formula {
  const data = parsed("formula", content) as Content;
  return {
    key: typeof data.key === "string" ? data.key : "",
    label: typeof data.label === "string" ? data.label : "",
    expression: typeof data.expression === "string" ? data.expression : "",
  };
}

/** Lo que guarda un bloque de ficha recién creado desde el menú "/". */
export function newSheetContent(type: SheetBlockType, taken: readonly string[]): Content {
  switch (type) {
    case "counter":
      return { key: uniqueKey("contador", taken), label: "Contador", value: 0, step: 1 };
    case "progress":
      return { key: uniqueKey("vida", taken), label: "Vida", value: 10, max: 10, color: "red" };
    case "status_list":
      return { items: [{ key: uniqueKey("envenenado", taken), label: "Envenenado", on: false }] };
    case "formula":
      return { key: "", label: "Resultado", expression: "" };
  }
}

/** Una clave que no esté usada ya en la página ("vida", "vida_2"…). */
export function uniqueKey(label: string, taken: readonly string[]): string {
  const base = variableKey(label).slice(0, 36) || "valor";
  const used = new Set(taken);
  if (!used.has(base)) return base;
  for (let n = 2; ; n += 1) if (!used.has(`${base}_${n}`)) return `${base}_${n}`;
}

const clamp = (value: number, min: number | null, max: number | null) =>
  Math.min(max ?? Infinity, Math.max(min ?? -Infinity, value));

/** El valor de un contador al pulsar − o + (sin pasarse del mínimo ni del máximo). */
export function stepCounter(counter: Counter, direction: 1 | -1): number {
  // Se redondea para que 0.1 + 0.2 no dé 0.30000000000000004
  const next = Math.round((counter.value + direction * counter.step) * 1e6) / 1e6;
  return clamp(next, counter.min, counter.max);
}

/** El valor de una barra al hacer clic en un punto (0 = inicio, 1 = final). */
export function progressAt(fraction: number, max: number): number {
  return Math.round(clamp(fraction, 0, 1) * Math.max(max, 0));
}

/** Las variables que definen los bloques de ficha (lo mismo que sheet_block_keys en la base). */
export function sheetBlockKeys(type: string, content: Content): string[] {
  switch (type) {
    case "counter":
    case "formula": {
      const { key } = type === "counter" ? counterOf(content) : formulaOf(content);
      return key ? [key] : [];
    }
    case "progress": {
      const { key } = progressOf(content);
      return key ? [key, `${key}_max`] : [];
    }
    case "status_list":
      return statusItemsOf(content).map((item) => item.key);
    default:
      return [];
  }
}

export type SheetBlockInput = { id: string; type: string; content: Content };
export type SheetPropertyInput = {
  key: string;
  type: PropertyType;
  value: Record<string, unknown> | null;
};

/**
 * Todas las variables de una página (SHEET-03): propiedades numéricas y casillas de la Infobox,
 * contadores, barras (@vida y @vida_max), casillas de estado (1 o 0) y fórmulas con clave.
 * `locked`: las que existen pero quien mira no puede ver (get_page_locked_variables) → 🔒.
 */
export function pageVariables(
  blocks: readonly SheetBlockInput[],
  properties: readonly SheetPropertyInput[],
  locked: readonly string[] = [],
): Record<string, VariableResult> {
  const found: [string, VariableDefinition][] = [];
  for (const property of properties) {
    if (property.type === "number") {
      const number = property.value?.number;
      found.push([
        property.key,
        typeof number === "number"
          ? { value: number }
          : { error: `@${property.key} no tiene valor.` },
      ]);
    } else if (property.type === "checkbox") {
      found.push([property.key, { value: property.value?.checked === true ? 1 : 0 }]);
    }
  }
  for (const block of blocks) {
    switch (block.type) {
      case "counter": {
        const counter = counterOf(block.content);
        if (counter.key) found.push([counter.key, { value: counter.value }]);
        break;
      }
      case "progress": {
        const progress = progressOf(block.content);
        if (!progress.key) break;
        found.push([progress.key, { value: progress.value }]);
        found.push([
          `${progress.key}_max`,
          progress.maxFormula ? { formula: progress.maxFormula } : { value: progress.max },
        ]);
        break;
      }
      case "status_list":
        for (const item of statusItemsOf(block.content)) {
          found.push([item.key, { value: item.on ? 1 : 0 }]);
        }
        break;
      case "formula": {
        const formula = formulaOf(block.content);
        if (formula.key) found.push([formula.key, { formula: formula.expression }]);
        break;
      }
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
  // Lo oculto manda: aunque además haya una visible con esa clave, el resultado no se calcula
  for (const key of locked) definitions[key] = { locked: true };
  return evaluateVariables(definitions);
}

/** El resultado de un bloque de fórmula (si tiene clave, el de su variable). */
export function formulaResult(
  formula: Formula,
  variables: Record<string, VariableResult>,
): Result<number | Locked> {
  if (!formula.expression.trim()) {
    return { ok: false, error: { code: "syntax", message: "Escribe una fórmula." } };
  }
  return (formula.key && variables[formula.key]) || evaluateWith(formula.expression, variables);
}

/** El máximo de una barra: un número fijo o lo que da su fórmula. */
export function progressMax(
  progress: Progress,
  variables: Record<string, VariableResult>,
): Result<number | Locked> {
  if (!progress.maxFormula) return { ok: true, value: progress.max };
  return (
    (progress.key && variables[`${progress.key}_max`]) ||
    evaluateWith(progress.maxFormula, variables)
  );
}

/** Un resultado como se escribe en la ficha: 3, -1,5 u «oculto». */
export function formatResult(value: number | Locked): string {
  return typeof value === "number"
    ? value.toLocaleString("es", { maximumFractionDigits: 2 })
    : es.sheet.lockedShort;
}
