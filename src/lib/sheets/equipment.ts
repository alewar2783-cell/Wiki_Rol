import { type EffectLine, type EffectTarget, effectNumberText } from "./effects";
import type { EffectRecipe } from "./effects-recipe";
import type { SheetItem } from "./inventory";

// «Equipado y efectos»: cada objeto puesto con lo que le hace al personaje, en una línea corta
// («Sumar Armadura 2»). Los renglones ocultos solo llegan al GM, que los ve marcados.

export type EquipmentEffect = { text: string; hidden: boolean };
export type EquipmentRow = { itemId: string; name: string; effects: EquipmentEffect[] };

export function effectText(
  line: Pick<EffectLine, "target" | "step" | "value">,
  targets: readonly EffectTarget[],
  recipe: EffectRecipe,
): string {
  const target = targets.find((one) => one.key === line.target)?.label ?? line.target;
  const step = recipe.steps.find((one) => one.key === line.step)?.label ?? line.step;
  return `${step} ${target} ${effectNumberText(line.value)}`;
}

export function equipmentRows(
  items: readonly SheetItem[],
  lines: readonly EffectLine[],
  targets: readonly EffectTarget[],
  recipe: EffectRecipe,
): EquipmentRow[] {
  return items
    .filter((item) => item.equipped)
    .map((item) => ({
      itemId: item.id,
      name: item.name,
      effects: lines
        .filter((line) => line.sourceKind === "item" && line.sourceId === item.id)
        .map((line) => ({ text: effectText(line, targets, recipe), hidden: line.hidden })),
    }));
}

/** Los espacios del muñeco: los que tienen algo se dibujan; los vacíos se juntan en una línea. */
export function splitSlots<T extends { used: number; items: readonly unknown[] }>(
  slots: readonly T[],
): { filled: T[]; free: T[] } {
  const filled = slots.filter((slot) => slot.items.length > 0 || slot.used > 0);
  return { filled, free: slots.filter((slot) => !filled.includes(slot)) };
}
