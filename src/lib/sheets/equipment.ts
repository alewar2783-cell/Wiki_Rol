import { withoutLinkMarks } from "@/lib/links/text-links";
import type { EffectLine } from "./effects";
import { itemZone, ZONES, zoneOf } from "./equipment-zones";
import type { SheetItem } from "./inventory";

// «Para pelear rápido»: de la cabeza a los pies, cada objeto puesto con su descripción, que es lo que hace (en Notion el
// efecto de un objeto es su descripción). Si además da bonos a la ficha, se marca.

export type EquipmentRow = {
  itemId: string;
  name: string;
  description: string;
  /** Da bonos a números de la ficha (renglones de efectos). */
  hasBonus: boolean;
};

export function equipmentRows(
  items: readonly SheetItem[],
  lines: readonly EffectLine[],
): EquipmentRow[] {
  return items
    .filter((item) => item.equipped)
    .map((item) => ({
      item,
      zone: ZONES.indexOf(item.slotKey ? zoneOf(item.slotKey) : itemZone(item)),
    }))
    .sort((a, b) => a.zone - b.zone)
    .map(({ item }) => item)
    .map((item) => ({
      itemId: item.id,
      name: item.name,
      description: item.description.trim(),
      hasBonus: lines.some((line) => line.sourceKind === "item" && line.sourceId === item.id),
    }));
}

/** Una descripción corta: hasta `max` letras, cortada en una palabra. `cut` dice si se recortó. */
export function shortText(text: string, max = 110): { text: string; cut: boolean } {
  const flat = withoutLinkMarks(text).replace(/\s+/g, " ").trim();
  if (flat.length <= max) return { text: flat, cut: false };
  const head = flat.slice(0, max);
  const space = head.lastIndexOf(" ");
  return { text: `${(space > max / 2 ? head.slice(0, space) : head).trimEnd()}…`, cut: true };
}

/** Los espacios del muñeco: los que tienen algo se dibujan; los vacíos se juntan en una línea. */
export function splitSlots<T extends { used: number; items: readonly unknown[] }>(
  slots: readonly T[],
): { filled: T[]; free: T[] } {
  const filled = slots.filter((slot) => slot.items.length > 0 || slot.used > 0);
  return { filled, free: slots.filter((slot) => !filled.includes(slot)) };
}
