import { LOCKED } from "@/engines/formula/evaluate";
import { evaluateVariables, type VariableResult } from "@/engines/formula/variables";
import { formatResult } from "@/lib/sheet/format-result";
import { asNumber, baseVariableDefinitions } from "./base-variables";
import { computeEffects, type EffectLine } from "./effects";
import type { EffectRecipe } from "./effects-recipe";
import type { SheetFieldConfig, SheetFieldKind, SheetModuleGroup } from "./definition";
import type { MiniDurationKind } from "./minis";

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

/** Lo propio de una mini-ficha (o de un modelo): nulo en las fichas de personaje. */
export type SheetMiniInfo = {
  name: string;
  ownerParticipationId: string | null;
  ownerCharacterName: string | null;
  durationKind: MiniDurationKind | null;
  roundsLeft: number | null;
  dismissed: boolean;
  starred: boolean;
  templateName: string | null;
};

export type SheetView = {
  id: string;
  worldId: string;
  kind: "character" | "mini" | "model";
  /** Solo las fichas de personaje tienen participación. */
  participationId: string | null;
  mini: SheetMiniInfo | null;
  playthroughId: string;
  pageId: string;
  templateId: string | null;
  appliedVersion: number;
  viewer: "gm" | "owner" | "mate";
  character: { name: string; playerName: string | null; portraitAssetId: string | null };
  modules: SheetModule[];
  fields: SheetField[];
};

/** Las variables de una ficha, tal como las ve quien mira (`locked`: las que no puede ver). */
export function sheetVariables(
  fields: readonly SheetField[],
  locked: readonly string[] = [],
  effects?: { lines: readonly EffectLine[]; recipe: EffectRecipe },
): Record<string, VariableResult> {
  const definitions = baseVariableDefinitions(fields, locked);
  return effects
    ? computeEffects(definitions, fields, locked, effects).variables
    : evaluateVariables(definitions);
}

export type FieldDisplay =
  | {
      kind: "value";
      text: string;
      number: number | null;
      fromFormula: boolean;
      overridden: boolean;
      /** El máximo de un recurso, como número: el texto lleva puntos de miles y no se vuelve a leer. */
      max?: number | null;
    }
  | { kind: "locked" }
  | { kind: "error"; message: string };

const plain = (
  text: string,
  number: number | null = null,
): Extract<FieldDisplay, { kind: "value" }> => ({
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
      return { ...plain(`${blank(current)}/${blank(max)}`, current), max };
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

/** Los dados de la ficha: no entran en fórmulas, pero sí en tiradas como @clave (con su bono de efectos). */
export function sheetDiceNotations(
  fields: readonly SheetField[],
  diceBonus: Record<string, number> = {},
): Record<string, string> {
  const notations: Record<string, string> = {};
  for (const field of fields) {
    if (field.kind !== "dice") continue;
    const notation = field.value.notation;
    if (typeof notation !== "string" || !notation.trim()) continue;
    // (sin el ruido de la coma flotante: 0.1 + 0.2 no es 0.30000000000000004)
    const bonus = Math.round((diceBonus[field.key] ?? 0) * 1e6) / 1e6;
    notations[field.key] =
      bonus === 0
        ? notation.trim()
        : `${notation.trim()} ${bonus > 0 ? "+" : "-"} ${Math.abs(bonus)}`;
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
