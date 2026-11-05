import { type EffectTarget, effectNumberText } from "@/lib/sheets/effects";
import type { EffectRecipe } from "@/lib/sheets/effects-recipe";
import { applyIncomingValue, parseNumberInput } from "@/lib/sheets/variables";
import { es } from "@/i18n/es";

// La lógica del editor de renglones, sin React: qué se muestra, qué se guarda y qué se rechaza.

export const MAX_LINES = 20;
export const MAX_VALUE = 1_000_000;

/** Un renglón en el editor. Los nuevos todavía no tienen id. */
export type EditableLine = {
  id: string | null;
  target: string;
  step: string;
  value: number;
  hidden: boolean;
};

/** Lo que se manda a guardar: `hidden` solo lo manda quien puede ocultar. */
export type EffectLineInput = { target: string; step: string; value: number; hidden?: boolean };

/** Los renglones sin id (los que el GM ocultó, que llegan anónimos al dueño) no se muestran ni se tocan. */
export function visibleLines<T extends { id: string | null }>(lines: readonly T[]): T[] {
  return lines.filter((line) => line.id !== null);
}

/** Lo escrito en el valor de un efecto: un número entre −1.000.000 y 1.000.000 (vacío no vale). */
export function parseEffectValue(text: string): { ok: true; value: number } | { ok: false } {
  const parsed = parseNumberInput(text);
  if (!parsed.ok || parsed.value === null || Math.abs(parsed.value) > MAX_VALUE) {
    return { ok: false };
  }
  return { ok: true, value: parsed.value };
}

export function saveInputs(lines: readonly EditableLine[], canHide: boolean): EffectLineInput[] {
  return lines.map((line) => ({
    target: line.target,
    step: line.step,
    value: line.value,
    ...(canHide ? { hidden: line.hidden } : {}),
  }));
}

/** Agrega un renglón nuevo a los que había, o dice por qué no se puede. */
export function commitNewLine(
  lines: readonly EditableLine[],
  draft: { target: string; step: string; valueText: string },
): { ok: true; lines: EditableLine[] } | { ok: false; error: string } {
  if (lines.length >= MAX_LINES) return { ok: false, error: es.effects.editor.tooMany };
  const value = parseEffectValue(draft.valueText);
  if (!value.ok) return { ok: false, error: es.effects.editor.invalidValue };
  return {
    ok: true,
    lines: [
      ...lines,
      { id: null, target: draft.target, step: draft.step, value: value.value, hidden: false },
    ],
  };
}

export function replaceAt(
  lines: readonly EditableLine[],
  index: number,
  patch: Partial<EditableLine>,
): EditableLine[] {
  return lines.map((line, at) => (at === index ? { ...line, ...patch } : line));
}

export function removeAt(lines: readonly EditableLine[], index: number): EditableLine[] {
  return lines.filter((_, at) => at !== index);
}

/** ¿El número o el tipo de un renglón ya no existen? Se avisa y se puede quitar. */
export function rowProblems(
  line: Pick<EditableLine, "target" | "step">,
  targets: readonly EffectTarget[],
  recipe: EffectRecipe,
): { target: boolean; step: boolean } {
  return {
    target: !targets.some((target) => target.key === line.target),
    step: !recipe.steps.some((step) => step.key === line.step),
  };
}

/** Un aviso en tiempo real no pisa lo que alguien está escribiendo en ese campo. */
export function valueFieldText(focused: boolean, draft: string, incoming: number): string {
  return applyIncomingValue(focused, draft, effectNumberText(incoming));
}

/** ¿Un objeto tiene efectos a la vista? Un renglón anónimo no cuenta: no se sabe de quién es. */
export function itemHasEffects(
  lines: readonly { sourceKind: string | null; sourceId: string | null }[],
  itemId: string,
): boolean {
  return lines.some((line) => line.sourceKind === "item" && line.sourceId === itemId);
}
