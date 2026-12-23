import type { ResourceDisplay } from "./definition";

// «Espacios por nivel»: varios recursos comunes de una vez, uno por nivel. La marca `level` en la
// configuración solo sirve para dibujarlos compactos, una fila por nivel.

export const MAX_SLOT_LEVELS = 9;
export const MAX_SLOTS_PER_LEVEL = 40;

export type SlotBar = { label: string; max: number; display: ResourceDisplay; level: number };

/** Un recurso por cada nivel con al menos un espacio. `counts[0]` es el nivel 1. */
export function slotBars(
  name: string,
  counts: readonly string[],
  display: ResourceDisplay,
  levelName: (name: string, level: number) => string,
): SlotBar[] | null {
  const bars: SlotBar[] = [];
  for (const [index, text] of counts.slice(0, MAX_SLOT_LEVELS).entries()) {
    const trimmed = text.trim();
    if (trimmed === "") continue;
    const max = Number(trimmed);
    if (!Number.isInteger(max) || max < 0 || max > MAX_SLOTS_PER_LEVEL) return null;
    if (max === 0) continue;
    bars.push({ label: levelName(name.trim(), index + 1), max, display, level: index + 1 });
  }
  return name.trim() !== "" && bars.length > 0 ? bars : null;
}
