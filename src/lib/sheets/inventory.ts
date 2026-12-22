import { z } from "zod";
import type { CatalogEffectLine } from "./effects";
import type { SheetField } from "./variables";

export type SheetItem = {
  id: string;
  sheetId: string;
  name: string;
  equipped: boolean;
  quantity: number;
  uses: number | null;
  types: string[];
  rarity: string | null;
  /** La categoría de 1 a 10, con un decimal (3,5): solo la usan los tipos que el molde marque. */
  grade: number | null;
  slotKey: string | null;
  slotCost: number;
  description: string;
  pageId: string | null;
  position: string;
};
export type IncomingItem = Pick<SheetItem, "id" | "name" | "quantity" | "types" | "rarity"> & {
  fromCharacter: string;
};
export type OutgoingItem = Pick<SheetItem, "id" | "name" | "quantity"> & { toCharacter: string };
/** Las listas del molde, en el orden del GM. */
export type ItemOptionLists = {
  types: string[];
  rarities: string[];
  colors?: Record<string, string>;
  /** Los tipos cuyos objetos llevan una categoría de 1 a 10. */
  graded?: string[];
};
export type SheetInventory = {
  items: SheetItem[];
  deleted: SheetItem[];
  incoming: IncomingItem[];
  outgoing: OutgoingItem[];
  options: ItemOptionLists;
  mates: { sheetId: string; characterName: string }[];
};
export type SlotUsage = {
  fieldId: string;
  moduleId: string;
  key: string;
  label: string;
  used: number;
  capacity: number;
  over: boolean;
  items: SheetItem[];
};
export type CatalogItem = Omit<SheetItem, "sheetId" | "equipped"> & {
  isPublic: boolean;
  /** Sus efectos al equiparlo (los ocultos solo los ve el GM). */
  effects: CatalogEffectLine[];
};
export type CatalogOptions = SheetInventory["options"] & {
  slots: { key: string; label: string }[];
  /** Las categorías de habilidades del molde predeterminado. */
  abilityCategories?: string[];
};
export type ItemFilter = {
  search: string;
  type: string | null;
  rarity: string | null;
  /** Solo lo que lleva puesto (los objetos del catálogo no se equipan). */
  equippedOnly?: boolean;
};
export type ItemSort = {
  column: "name" | "quantity" | "uses" | "rarity" | "equipped";
  direction: "asc" | "desc";
};

/** El panel de un objeto se abre en la misma ficha. */
export function openItemHref(itemId: string): string {
  return `?objeto=${itemId}`;
}

/** Qué muestra el panel según la dirección: lo que ya no está en la lista avisa, en vez de romperse. */
export function panelState<T extends { id: string }>(
  param: string | undefined,
  items: readonly T[],
): { kind: "closed" } | { kind: "open"; item: T } | { kind: "gone" } {
  if (!z.uuid().safeParse(param).success) return { kind: "closed" };
  const item = items.find((one) => one.id === param);
  return item ? { kind: "open", item } : { kind: "gone" };
}

/** Para quién se toma del catálogo: el GM elige la ficha; un jugador, la de su personaje activo. */
export function catalogTakeTarget(role: string, activeSheetId: string | null): string | null {
  return role === "gm" ? "choose" : activeSheetId;
}

export const MIN_GRADE = 1;
export const MAX_GRADE = 10;

/** Una categoría válida: de 1 a 10, con un decimal como mucho (la misma regla que la base). */
export function isGrade(value: number): boolean {
  return value >= MIN_GRADE && value <= MAX_GRADE && Number(value.toFixed(1)) === value;
}

/** Si el objeto lleva categoría: por su tipo, o porque ya tiene una (cambiar el molde no la esconde). */
export function takesGrade(
  item: Pick<SheetItem, "types" | "grade">,
  graded: readonly string[] | undefined,
): boolean {
  return item.grade !== null || item.types.some((type) => graded?.includes(type));
}

/** Los tipos para leer, con la categoría al lado del que la usa: «Reliquia 3,5». */
export function typeLabels(
  item: Pick<SheetItem, "types" | "grade">,
  graded: readonly string[] | undefined,
): string[] {
  if (item.grade === null) return [...item.types];
  const grade = String(item.grade).replace(".", ",");
  const owner = item.types.findIndex((type) => graded?.includes(type));
  // Sin un tipo que la use (el molde cambió), la categoría se lee igual
  if (owner < 0) return [...item.types, grade];
  return item.types.map((type, index) => (index === owner ? `${type} ${grade}` : type));
}

/** Una moneda o una cantidad: borrar el número deja 0, y − no baja de 0. */
export function atLeastZero(value: number | null): number {
  return Math.max(value ?? 0, 0);
}

/** Cuánto ocupa cada espacio. Un objeto cuenta una vez, sea cual sea su cantidad. */
export function slotUsage(fields: readonly SheetField[], items: readonly SheetItem[]): SlotUsage[] {
  return fields
    .filter((field) => field.kind === "slot")
    .map((field) => {
      const inSlot = items.filter((item) => item.equipped && item.slotKey === field.key);
      const used = inSlot.reduce((total, item) => total + item.slotCost, 0);
      const capacity = typeof field.value.capacity === "number" ? field.value.capacity : 0;
      return {
        fieldId: field.id,
        moduleId: field.moduleId,
        key: field.key,
        label: field.label,
        used,
        capacity,
        over: used > capacity,
        items: inSlot,
      };
    });
}

/** Lo equipado que no está en ningún espacio de esta ficha: no tiene límite. */
export function unslottedEquipped(
  fields: readonly SheetField[],
  items: readonly SheetItem[],
): SheetItem[] {
  const slots = new Set(fields.filter((field) => field.kind === "slot").map((field) => field.key));
  return items.filter((item) => item.equipped && (!item.slotKey || !slots.has(item.slotKey)));
}

function folded(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/** Lo vacío (sin usos, sin rareza) queda siempre al final. */
function compareValues(a: string | number | null, b: string | number | null): number | null {
  if (a === null && b === null) return 0;
  if (a === null || b === null) return null;
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b), "es");
}

/** Lo que muestra la tabla: con la búsqueda, los filtros y el orden. */
export function visibleItems<T extends SheetItem | CatalogItem>(
  items: readonly T[],
  filter: ItemFilter,
  sort: ItemSort,
  /** Las rarezas en el orden del GM (de Común a la más alta): así se ordenan, no por abecedario. */
  rarities: readonly string[] = [],
): T[] {
  const search = folded(filter.search.trim());
  const sign = sort.direction === "asc" ? 1 : -1;
  const read = (item: T): string | number | null => {
    if (sort.column === "equipped") return "equipped" in item && item.equipped ? 1 : 0;
    if (sort.column === "rarity" && item.rarity !== null) {
      const place = rarities.indexOf(item.rarity);
      // Una que ya no está en la lista va después de las que sí
      return place < 0 ? rarities.length : place;
    }
    return item[sort.column];
  };
  return items
    .filter(
      (item) =>
        folded(item.name).includes(search) &&
        (filter.type === null || item.types.includes(filter.type)) &&
        (filter.rarity === null || item.rarity === filter.rarity) &&
        (!filter.equippedOnly || ("equipped" in item && item.equipped)),
    )
    .sort((a, b) => {
      const compared = compareValues(read(a), read(b));
      if (compared === null) return read(a) === null ? 1 : -1;
      return compared * sign || a.position.localeCompare(b.position);
    });
}

/**
 * Cuánto se usa y cuánto se recibe al convertir monedas. Con BigInt, porque los valores llegan a
 * 1.000.000.000.000 y sus productos ya no entran en un número común.
 */
export function coinConversion(
  amount: number,
  fromValue: number,
  toValue: number,
): { used: number; received: number } {
  if (![amount, fromValue, toValue].every(Number.isSafeInteger) || fromValue < 1 || toValue < 1) {
    return { used: 0, received: 0 };
  }
  const from = BigInt(fromValue);
  const to = BigInt(toValue);
  const received = (BigInt(amount) * from) / to;
  const used = (received * to + from - BigInt(1)) / from;
  return { used: Number(used), received: Number(received) };
}
