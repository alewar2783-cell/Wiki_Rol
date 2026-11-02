import { LOCKED } from "@/engines/formula/evaluate";
import {
  evaluateVariables,
  type VariableDefinition,
  type VariableResult,
} from "@/engines/formula/variables";
import { formatResult } from "@/lib/sheet/sheet";
import type { SheetFieldConfig, SheetFieldKind, SheetModuleGroup } from "./definition";

// Lo que llega de get_sheet y cómo se calcula: cada campo es una variable (@fuerza) con las mismas
// reglas que las de una página (claves repetidas, ciclos, 🔒). Lógica pura: sin React ni Supabase.

export type SheetField = {
  id: string;
  moduleId: string;
  key: string;
  label: string;
  kind: SheetFieldKind;
  config: SheetFieldConfig;
  value: Record<string, unknown>;
  formula: string | null;
  origin: "template" | "player";
  isHidden: boolean;
  position: string;
};

export type SheetModule = {
  id: string;
  key: string;
  label: string;
  group: SheetModuleGroup;
  hud: boolean;
  isPublic: boolean;
  position: string;
};

export type SheetView = {
  id: string;
  worldId: string;
  participationId: string;
  playthroughId: string;
  pageId: string;
  templateId: string | null;
  appliedVersion: number;
  viewer: "gm" | "owner" | "mate";
  character: { name: string; playerName: string | null; portraitAssetId: string | null };
  modules: SheetModule[];
  fields: SheetField[];
};

const asNumber = (value: unknown): number | null => (typeof value === "number" ? value : null);

/** Las variables de una ficha, tal como las ve quien mira (`locked`: las que no puede ver). */
export function sheetVariables(
  fields: readonly SheetField[],
  locked: readonly string[] = [],
): Record<string, VariableResult> {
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
  return evaluateVariables(definitions);
}

export type FieldDisplay =
  | {
      kind: "value";
      text: string;
      number: number | null;
      fromFormula: boolean;
      overridden: boolean;
    }
  | { kind: "locked" }
  | { kind: "error"; message: string };

const plain = (text: string, number: number | null = null): FieldDisplay => ({
  kind: "value",
  text,
  number,
  fromFormula: false,
  overridden: false,
});

const blank = (value: number | null) => (value === null ? "—" : formatResult(value));

/** Qué se muestra en un campo: su valor en palabras, 🔒 o el error de su fórmula. */
export function fieldDisplay(
  field: SheetField,
  variables: Record<string, VariableResult>,
): FieldDisplay {
  switch (field.kind) {
    case "number": {
      const overridden = asNumber(field.value.override) !== null;
      const unit = field.config.unit ?? "";
      const fromFormula = Boolean(field.formula);
      if (!overridden && !fromFormula && asNumber(field.value.number) === null) return plain("");
      const result = variables[field.key];
      if (!result) return plain("");
      if (!result.ok) return { kind: "error", message: result.error.message };
      if (result.value === LOCKED) return { kind: "locked" };
      return {
        kind: "value",
        text: `${formatResult(result.value)}${unit}`,
        number: result.value,
        fromFormula,
        overridden,
      };
    }
    case "resource": {
      const current = asNumber(field.value.current);
      let max: number | null = asNumber(field.value.max);
      if (field.formula) {
        const result = variables[`${field.key}_max`];
        if (result && !result.ok) return { kind: "error", message: result.error.message };
        if (result?.value === LOCKED) return { kind: "locked" };
        max = result?.value ?? null;
      }
      return plain(`${blank(current)}/${blank(max)}`, current);
    }
    case "training": {
      const current = asNumber(field.value.current);
      const target = asNumber(field.value.target);
      return plain(`${blank(current)}/${target === null ? "?" : formatResult(target)}`, current);
    }
    case "checkbox":
      return plain(
        field.value.checked === true ? "sí" : "no",
        field.value.checked === true ? 1 : 0,
      );
    case "status":
      return plain(field.value.on === true ? "sí" : "no", field.value.on === true ? 1 : 0);
    case "dice":
      return plain(typeof field.value.notation === "string" ? field.value.notation : "");
    case "text":
      return plain(typeof field.value.text === "string" ? field.value.text : "");
    case "slot":
      return plain(blank(asNumber(field.value.capacity)), asNumber(field.value.capacity));
  }
}

/** Los dados de la ficha: no entran en fórmulas, pero sí en tiradas como @clave. */
export function sheetDiceNotations(fields: readonly SheetField[]): Record<string, string> {
  const notations: Record<string, string> = {};
  for (const field of fields) {
    if (field.kind !== "dice") continue;
    const notation = field.value.notation;
    if (typeof notation === "string" && notation.trim()) notations[field.key] = notation.trim();
  }
  return notations;
}

/** Lo que se escribió en un número: acepta coma decimal, y vacío es "sin valor". */
export function parseNumberInput(text: string): { ok: true; value: number | null } | { ok: false } {
  const clean = text.trim();
  if (clean === "") return { ok: true, value: null };
  // "10.000" son miles; "1.5" es un decimal
  if (/^\d{1,3}(\.\d{3})+$/.test(clean))
    return { ok: true, value: Number(clean.replaceAll(".", "")) };
  if (!/^[+-]?(\d+[.,]?\d*|[.,]\d+)$/.test(clean)) return { ok: false };
  const value = Number(clean.replace(",", "."));
  return Number.isFinite(value) ? { ok: true, value } : { ok: false };
}

/** Lo escrito en una moneda o una cantidad: un negativo no es "gastar", así que no vale. */
export function parseAtLeast(
  text: string,
  min: number | undefined,
): { ok: true; value: number | null } | { ok: false } {
  const parsed = parseNumberInput(text);
  if (parsed.ok && min !== undefined && parsed.value !== null && parsed.value < min) {
    return { ok: false };
  }
  return parsed;
}

/** Un aviso en tiempo real no pisa lo que alguien está escribiendo en ese campo. */
export function applyIncomingValue(focused: boolean, draft: string, incoming: string): string {
  return focused ? draft : incoming;
}
