// Lector de CSV (el de Notion: BOM, comillas dobles, saltos de línea dentro de una celda). Lógica pura.

export type CsvTable = { columns: string[]; rows: string[][] };

/** Parte el texto en filas de celdas. Tolera «\r\n», comillas escapadas («""») y una última línea sin salto. */
export function parseCsv(input: string): CsvTable {
  const text = input.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i]!;
    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += char;
    } else if (char === '"' && cell === "") quoted = true;
    else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += char;
  }
  if (cell !== "" || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  const [columns = [], ...body] = rows.filter((r) => r.some((c) => c !== "") || r.length > 1);
  return { columns, rows: body };
}

/** La tabla como texto simple alineado con « | », para mostrarla en un bloque de código. */
export function csvToText(table: CsvTable): string {
  const line = (cells: string[]) => cells.map((c) => c.replaceAll("\n", " ")).join(" | ");
  return [line(table.columns), ...table.rows.map(line)].join("\n");
}
