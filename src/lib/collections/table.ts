import type { Calendar } from "@/engines/calendar";
import type { PropertyType, SelectOption } from "@/lib/infobox/schema";
import { optionIds, valueText } from "@/lib/infobox/values";
import { normalize } from "@/lib/links/mentions";

// La tabla de una colección (DB-07): ordenar, filtrar y agrupar se hace en el navegador con lo
// que ya llegó filtrado por la base (lo oculto nunca llegó, así que no se puede filtrar por ello).

export type Column = {
  id: string;
  key: string;
  label: string;
  type: PropertyType;
  options: SelectOption[];
  relation: { collectionId: string | null; multiple: boolean };
  position: string;
  /** Fecha: su calendario; null si no es una fecha o si fue borrado. */
  calendar: Calendar | null;
  /** Fecha: su calendario no se pudo leer o no valida. */
  calendarError?: boolean;
  /** Solo llegan al GM. */
  visibility: string | null;
  visibleTo: string[];
};

export type Entry = {
  id: string;
  title: string;
  icon: string | null;
  knownByActive: boolean;
  /** Solo llega al GM. */
  visibility: string | null;
  /** Valor de cada celda visible, por id de columna. */
  cells: Record<string, Record<string, unknown>>;
  /** Solo para el GM: las celdas que no son "como la entrada" (gm o custom). */
  cellVisibility: Record<string, string>;
  /** La primera imagen de su Infobox que se puede ver (portada en la galería). */
  cover?: string | null;
  /** Nombre de su expansión, si es de una (EXP-08). */
  expansion?: string | null;
};

/** "title" ordena por el nombre de la entrada. */
export type Sort = { by: string; dir: "asc" | "desc" };

/**
 * Un filtro de columna. `value` según el tipo: id de opción (select/etiquetas), "true"/"false"
 * (casilla), "<5" ">=10" "7" (número, o número de día en una fecha) o texto que debe contener
 * (el resto).
 */
export type ColumnFilter = { columnId: string; value: string };

const collator = new Intl.Collator("es", { numeric: true, sensitivity: "base" });

/** El texto de un valor de esta columna ("" si está vacío). */
export function columnText(column: Column, value: Record<string, unknown> | null | undefined) {
  const calendar = column.calendarError ? undefined : column.calendar;
  return valueText(column.type, column.options, value, undefined, calendar) ?? "";
}

/** El texto de una celda para buscar u ordenar ("" si está vacía o no llegó). */
export function cellText(column: Column, entry: Entry): string {
  return columnText(column, entry.cells[column.id]);
}

/** Un valor numérico para ordenar o sumar (número, día de una fecha, casilla 0/1); null si está vacío. */
export function cellNumber(column: Column, entry: Entry): number | null {
  const value = entry.cells[column.id];
  if (column.type === "number") return typeof value?.number === "number" ? value.number : null;
  if (column.type === "date") return typeof value?.day === "number" ? value.day : null;
  if (column.type === "checkbox") return value?.checked === true ? 1 : 0;
  return null;
}

/** Compara dos entradas por un criterio; 0 si empatan. Las celdas vacías van siempre al final. */
function compareBy(column: Column | undefined, sign: number, a: Entry, b: Entry): number {
  if (!column) return sign * collator.compare(a.title, b.title);
  if (["number", "checkbox", "date"].includes(column.type)) {
    const x = cellNumber(column, a);
    const y = cellNumber(column, b);
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
    return sign * (x - y);
  }
  const x = cellText(column, a);
  const y = cellText(column, b);
  if (!x || !y) return x === y ? 0 : x ? -1 : 1;
  return sign * collator.compare(x, y);
}

/**
 * Ordena por varios criterios, en orden (el segundo desempata el primero). Sin cambiar la lista
 * original. Un criterio cuya columna no llegó ordena por el nombre. Al final desempatan el nombre
 * y el id, para que el resultado no dependa del orden de entrada.
 */
export function sortEntriesBy(
  entries: readonly Entry[],
  columns: readonly Column[],
  sorts: readonly Sort[],
) {
  const keys = sorts.map((sort) => ({
    column: columns.find((item) => item.id === sort.by),
    sign: sort.dir === "desc" ? -1 : 1,
  }));
  return [...entries].sort((a, b) => {
    for (const key of keys) {
      const result = compareBy(key.column, key.sign, a, b);
      if (result !== 0) return result;
    }
    return collator.compare(a.title, b.title) || a.id.localeCompare(b.id);
  });
}

/** Ordena por un criterio (o por nombre si es null). Las celdas vacías van siempre al final. */
export function sortEntries(
  entries: readonly Entry[],
  columns: readonly Column[],
  sort: Sort | null,
) {
  return sortEntriesBy(entries, columns, sort ? [sort] : []);
}

/** Un rango de números; `open` = sin incluir el extremo ("<5" no incluye el 5). */
export type NumberRange = { min: number; max: number; minOpen?: boolean; maxOpen?: boolean };

/** Lee "<5", ">= 10", "7" o "3-8" como un rango de números. */
export function numberRange(text: string): NumberRange | null {
  const clean = text.replace(/\s+/g, "").replace(",", ".");
  const range = /^(-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)$/.exec(clean);
  if (range) return { min: Number(range[1]), max: Number(range[2]) };
  const match = /^(<=|>=|<|>|=)?(-?\d+(?:\.\d+)?)$/.exec(clean);
  if (!match) return null;
  const n = Number(match[2]);
  switch (match[1]) {
    case "<":
      return { min: -Infinity, max: n, maxOpen: true };
    case "<=":
      return { min: -Infinity, max: n };
    case ">":
      return { min: n, max: Infinity, minOpen: true };
    case ">=":
      return { min: n, max: Infinity };
    default:
      return { min: n, max: n };
  }
}

export function inRange(n: number, range: NumberRange): boolean {
  return (
    (range.minOpen ? n > range.min : n >= range.min) &&
    (range.maxOpen ? n < range.max : n <= range.max)
  );
}

function matchesColumn(column: Column, entry: Entry, value: string): boolean {
  if (!value) return true;
  const cell = entry.cells[column.id];
  switch (column.type) {
    case "select":
      return cell?.option_id === value;
    case "multi_select":
      return optionIds(cell).includes(value);
    case "checkbox":
      return (cell?.checked === true) === (value === "true");
    case "number":
    case "date": {
      const range = numberRange(value);
      const n = cellNumber(column, entry);
      return range !== null && n !== null && inRange(n, range);
    }
    default:
      return normalize(cellText(column, entry)).includes(normalize(value));
  }
}

/**
 * Las entradas que pasan los filtros: `text` busca en el nombre y en todas las celdas
 * (sin tildes ni mayúsculas); cada filtro de columna tiene que cumplirse.
 */
export function filterEntries(
  entries: readonly Entry[],
  columns: readonly Column[],
  text: string,
  filters: readonly ColumnFilter[],
): Entry[] {
  const query = normalize(text);
  const active = filters
    .map((filter) => ({ filter, column: columns.find((column) => column.id === filter.columnId) }))
    .filter(
      (item): item is { filter: ColumnFilter; column: Column } =>
        !!item.column && !!item.filter.value,
    );
  return entries.filter(
    (entry) =>
      (!query ||
        normalize(entry.title).includes(query) ||
        columns.some((column) => normalize(cellText(column, entry)).includes(query))) &&
      active.every(({ filter, column }) => matchesColumn(column, entry, filter.value)),
  );
}

export type Group = { key: string; label: string | null; entries: Entry[] };

/**
 * Agrupa por una columna de opciones, etiquetas o casilla (en el orden de sus opciones; las
 * vacías al final). Con etiquetas, una entrada sale en cada grupo de sus etiquetas.
 */
export function groupEntries(
  entries: readonly Entry[],
  column: Column,
  yesNo: readonly [string, string],
): Group[] {
  if (column.type === "checkbox") {
    return [
      {
        key: "true",
        label: yesNo[0],
        entries: entries.filter((e) => e.cells[column.id]?.checked === true),
      },
      {
        key: "false",
        label: yesNo[1],
        entries: entries.filter((e) => e.cells[column.id]?.checked !== true),
      },
    ].filter((group) => group.entries.length > 0);
  }
  const ids = (entry: Entry) =>
    column.type === "multi_select"
      ? optionIds(entry.cells[column.id])
      : typeof entry.cells[column.id]?.option_id === "string"
        ? [entry.cells[column.id]!.option_id as string]
        : [];
  const groups: Group[] = column.options.map((option) => ({
    key: option.id,
    label: option.label,
    entries: entries.filter((entry) => ids(entry).includes(option.id)),
  }));
  const known = new Set(column.options.map((option) => option.id));
  groups.push({
    key: "",
    label: null,
    entries: entries.filter((entry) => !ids(entry).some((id) => known.has(id))),
  });
  return groups.filter((group) => group.entries.length > 0);
}

/** Se puede agrupar por columnas de opciones, etiquetas y casillas. */
export const canGroupBy = (column: Column) =>
  column.type === "select" || column.type === "multi_select" || column.type === "checkbox";

/** Edición masiva: sin un valor, aplicar vaciaría la columna; en una fecha no se permite. */
export const canApplyBulk = (column: Column, value: Record<string, unknown> | null) =>
  column.type !== "date" || value !== null;
