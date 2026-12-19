// Tabla simple dentro de una página (bloque «table»): una cuadrícula de textos con encabezado opcional.
// No es una base de datos (eso son las colecciones): las celdas son texto plano.

export const TABLE_MAX_ROWS = 50;
export const TABLE_MAX_COLS = 12;
export const TABLE_MAX_CELL = 2000;

export type TableData = { header: boolean; rows: string[][] };

const blank = (count: number) => Array.from({ length: count }, () => "");

/** Una tabla nueva: 3 filas × 3 columnas, con encabezado. */
export const newTable = (): TableData => ({
  header: true,
  rows: [blank(3), blank(3), blank(3)],
});

/** Lo que guarda el bloque → una tabla rectangular y dentro de los límites (si no es válido, una nueva). */
export function tableOf(content: Record<string, unknown>): TableData {
  const raw = Array.isArray(content.rows) ? content.rows : [];
  const rows = raw
    .slice(0, TABLE_MAX_ROWS)
    .map((row) =>
      (Array.isArray(row) ? row : [])
        .slice(0, TABLE_MAX_COLS)
        .map((cell) => (typeof cell === "string" ? cell.slice(0, TABLE_MAX_CELL) : "")),
    );
  const width = Math.max(1, ...rows.map((row) => row.length));
  if (rows.length === 0) return { ...newTable(), header: content.header !== false };
  return {
    header: content.header !== false,
    rows: rows.map((row) => [...row, ...blank(width - row.length)]),
  };
}

export const tableToContent = (table: TableData): Record<string, unknown> => ({
  header: table.header,
  rows: table.rows,
});

export const canAddRow = (table: TableData) => table.rows.length < TABLE_MAX_ROWS;
export const canAddCol = (table: TableData) => (table.rows[0]?.length ?? 0) < TABLE_MAX_COLS;

/** Agrega una fila vacía después de la fila `after` (o al final). */
export function addRow(table: TableData, after: number = table.rows.length - 1): TableData {
  if (!canAddRow(table)) return table;
  const width = table.rows[0]?.length ?? 1;
  const rows = [...table.rows];
  rows.splice(Math.min(Math.max(after + 1, 0), rows.length), 0, blank(width));
  return { ...table, rows };
}

/** Quita una fila (siempre queda al menos una). */
export function removeRow(table: TableData, index: number): TableData {
  if (table.rows.length <= 1) return table;
  return { ...table, rows: table.rows.filter((_, i) => i !== index) };
}

/** Agrega una columna vacía después de la columna `after` (o al final). */
export function addCol(
  table: TableData,
  after: number = (table.rows[0]?.length ?? 1) - 1,
): TableData {
  if (!canAddCol(table)) return table;
  return {
    ...table,
    rows: table.rows.map((row) => {
      const next = [...row];
      next.splice(Math.min(Math.max(after + 1, 0), next.length), 0, "");
      return next;
    }),
  };
}

/** Quita una columna (siempre queda al menos una). */
export function removeCol(table: TableData, index: number): TableData {
  if ((table.rows[0]?.length ?? 0) <= 1) return table;
  return { ...table, rows: table.rows.map((row) => row.filter((_, i) => i !== index)) };
}

export function setCell(table: TableData, row: number, col: number, text: string): TableData {
  return {
    ...table,
    rows: table.rows.map((cells, r) =>
      r === row
        ? cells.map((cell, c) => (c === col ? text.slice(0, TABLE_MAX_CELL) : cell))
        : cells,
    ),
  };
}

/** La tabla como texto para buscar y exportar: celdas separadas por tabulador. */
export const tablePlainText = (table: TableData) =>
  table.rows.map((row) => row.join("\t")).join("\n");

/** La tabla en Markdown (GFM): la primera fila es el encabezado (si no hay, queda una cabecera vacía). */
export function tableToMarkdown(table: TableData): string[] {
  const cell = (text: string) => text.replace(/\|/g, "\\|").replace(/\n/g, " ");
  const line = (cells: string[]) => `| ${cells.map(cell).join(" | ")} |`;
  const width = table.rows[0]?.length ?? 1;
  const [first, ...rest] = table.header ? table.rows : [blank(width), ...table.rows];
  return [line(first ?? blank(width)), line(blank(width).map(() => "---")), ...rest.map(line)];
}
