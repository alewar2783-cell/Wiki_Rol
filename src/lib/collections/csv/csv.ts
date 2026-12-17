export type CsvSeparator = "," | ";" | "\t";

const BOM = "\uFEFF";
const CANDIDATES: CsvSeparator[] = [";", ",", "\t"];

/** Elige el separador contando en la primera línea, fuera de comillas. Empate → «;». */
function detectSeparator(text: string): CsvSeparator {
  const counts: Record<CsvSeparator, number> = { ",": 0, ";": 0, "\t": 0 };
  let inQuotes = false;
  for (const ch of text) {
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes) {
      if (ch === "\n" || ch === "\r") break;
      if (ch === "," || ch === ";" || ch === "\t") counts[ch]++;
    }
  }
  let best: CsvSeparator = ";";
  for (const c of CANDIDATES) if (counts[c] > counts[best]) best = c;
  return best;
}

export function parseCsv(input: string): {
  rows: string[][];
  separator: CsvSeparator;
} {
  const text = input.startsWith(BOM) ? input.slice(1) : input;
  const separator = detectSeparator(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  let touched = false; // hay algo en la fila actual

  const endCell = () => {
    row.push(cell);
    cell = "";
  };
  const endRow = () => {
    endCell();
    rows.push(row);
    row = [];
    touched = false;
  };

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else inQuotes = false;
      } else cell += ch;
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
      touched = true;
    } else if (ch === separator) {
      endCell();
      touched = true;
    } else if (ch === "\r") {
      if (text[i + 1] === "\n") i++;
      endRow();
    } else if (ch === "\n") {
      endRow();
    } else {
      cell += ch;
      touched = true;
    }
  }
  if (touched || cell !== "" || row.length > 0) endRow();
  return { rows, separator };
}

function escapeCell(cell: string): string {
  return /[;,\t"\r\n]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell;
}

export function toCsv(rows: string[][]): string {
  return BOM + rows.map((r) => r.map(escapeCell).join(";")).join("\r\n");
}
