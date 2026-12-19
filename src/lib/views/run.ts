import {
  type Column,
  type ColumnFilter,
  type Entry,
  filterEntries,
  type Group,
  groupEntries,
  type Sort,
  sortEntriesBy,
} from "@/lib/collections/table";

// El motor de vistas (PR 1 de bases de datos): lo que muestra una vista = buscar y filtrar, ordenar
// por varios criterios y agrupar. Código puro y sin permisos propios: trabaja sobre lo que la base
// ya recortó, así que una columna que no llegó no se puede filtrar, ordenar ni agrupar.

export type ViewQuery = {
  text: string;
  filters: readonly ColumnFilter[];
  sorts: readonly Sort[];
  /** id de la columna por la que agrupar ("" = sin agrupar). */
  groupBy: string;
};

export type ViewResult = {
  /** Las filas que pasan, ya ordenadas. */
  entries: Entry[];
  /** Vacío si no se agrupa o si la columna no llegó ni se puede agrupar. */
  groups: Group[];
};

const canGroup = (column: Column) =>
  column.type === "select" || column.type === "multi_select" || column.type === "checkbox";

export function runView(
  entries: readonly Entry[],
  columns: readonly Column[],
  query: ViewQuery,
  yesNo: readonly [string, string],
): ViewResult {
  const filtered = filterEntries(entries, columns, query.text, query.filters);
  const sorted = sortEntriesBy(filtered, columns, query.sorts);
  const column = columns.find((item) => item.id === query.groupBy);
  return {
    entries: sorted,
    groups: column && canGroup(column) ? groupEntries(sorted, column, yesNo) : [],
  };
}
