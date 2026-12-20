import type { Column, Entry } from "@/lib/collections/table";
import type { SheetItem } from "@/lib/sheets/inventory";

// El inventario de una ficha visto por el motor de vistas. Solo TRANSFORMA lo que get_sheet_items ya entregó
// (y esa función ya recortó lo que cada quien puede ver): no lee nada de la base ni tiene permisos propios.

/** Ids fijos de las columnas del inventario (las vistas guardadas los citan). */
export const ITEM_COLUMNS = {
  equipped: "equipado",
  quantity: "cantidad",
  uses: "usos",
  types: "tipo",
  rarity: "rareza",
  effects: "efectos",
  slot: "espacio",
} as const;

export type ItemColumnLabels = Record<keyof typeof ITEM_COLUMNS, string>;

/** Las listas del molde. Los colores se piden aparte con `optionColor` (el motor no los usa). */
export type ItemOptionLists = { types: readonly string[]; rarities: readonly string[] };

/** Las opciones del molde y, al final, cada valor que un objeto tiene y la lista ya no (se conserva y se muestra). */
function optionsOf(listed: readonly string[], used: Iterable<string>) {
  const names = [...new Set([...listed, ...[...used].filter(Boolean)])];
  return names.map((name) => ({ id: name, label: name }));
}

const base = (
  id: string,
  label: string,
  type: Column["type"],
  position: string,
  options: Column["options"] = [],
): Column => ({
  id,
  key: id,
  label,
  type,
  options,
  relation: { collectionId: null, multiple: true },
  position,
  calendar: null,
  visibility: null,
  visibleTo: [],
});

/** Las columnas del inventario. Las opciones salen del molde más lo que los objetos ya tengan. */
export function itemColumns(
  items: readonly SheetItem[],
  lists: ItemOptionLists,
  labels: ItemColumnLabels,
): Column[] {
  return [
    base(ITEM_COLUMNS.equipped, labels.equipped, "checkbox", "a1"),
    base(ITEM_COLUMNS.quantity, labels.quantity, "number", "a2"),
    base(ITEM_COLUMNS.uses, labels.uses, "number", "a3"),
    base(
      ITEM_COLUMNS.types,
      labels.types,
      "multi_select",
      "a4",
      optionsOf(
        lists.types,
        items.flatMap((item) => item.types),
      ),
    ),
    base(
      ITEM_COLUMNS.rarity,
      labels.rarity,
      "select",
      "a5",
      optionsOf(
        lists.rarities,
        items.flatMap((item) => (item.rarity ? [item.rarity] : [])),
      ),
    ),
    base(ITEM_COLUMNS.effects, labels.effects, "text", "a6"),
    base(ITEM_COLUMNS.slot, labels.slot, "text", "a7"),
  ];
}

/** Un objeto como fila del motor. El nombre es el título; el id es el del objeto. */
export function itemEntry(item: SheetItem): Entry {
  const cells: Entry["cells"] = {
    [ITEM_COLUMNS.equipped]: { checked: item.equipped },
    [ITEM_COLUMNS.quantity]: { number: item.quantity },
  };
  if (item.uses !== null) cells[ITEM_COLUMNS.uses] = { number: item.uses };
  if (item.types.length > 0) cells[ITEM_COLUMNS.types] = { option_ids: [...item.types] };
  if (item.rarity) cells[ITEM_COLUMNS.rarity] = { option_id: item.rarity };
  if (item.description) cells[ITEM_COLUMNS.effects] = { text: item.description };
  if (item.slotKey) cells[ITEM_COLUMNS.slot] = { text: item.slotKey };
  return {
    id: item.id,
    title: item.name,
    icon: null,
    knownByActive: true,
    visibility: null,
    cells,
    cellVisibility: {},
  };
}

export const itemEntries = (items: readonly SheetItem[]): Entry[] => items.map(itemEntry);
