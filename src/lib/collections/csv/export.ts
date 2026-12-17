import { optionIds, relatedPages } from "@/lib/infobox/values";
import type { Column, Entry } from "../table";
import { toCsv } from "./csv";

/** Las columnas que viajan en el CSV: todas menos imagen y audio, en orden por position. */
export function csvColumns(columns: Column[]): Column[] {
  return columns
    .filter((c) => c.type !== "image" && c.type !== "audio")
    .sort((a, b) => (a.position < b.position ? -1 : a.position > b.position ? 1 : 0));
}

/** Una celda que una planilla leería como fórmula lleva ' delante. */
function guard(text: string): string {
  return /^[=+\-@]/.test(text) ? `'${text}` : text;
}

function cellValue(column: Column, entry: Entry): string {
  const value = entry.cells[column.id];
  if (!value) return "";
  switch (column.type) {
    case "text":
      return typeof value.text === "string" ? guard(value.text) : "";
    case "number":
      return typeof value.number === "number" ? String(value.number) : "";
    case "checkbox":
      return typeof value.checked === "boolean" ? (value.checked ? "sí" : "no") : "";
    case "select": {
      const id = value.option_id;
      return guard(column.options.find((o) => o.id === id)?.label ?? "");
    }
    case "multi_select": {
      const labels = optionIds(value).flatMap((id) => {
        const label = column.options.find((o) => o.id === id)?.label;
        return label ? [label] : [];
      });
      return guard(labels.join(", "));
    }
    case "date":
      return typeof value.day === "number" ? String(value.day) : "";
    case "relation": {
      const titles = relatedPages(value).flatMap((p) => ("title" in p ? [p.title] : []));
      return guard(titles.join(" | "));
    }
    default:
      return "";
  }
}

export function entriesToCsv(columns: Column[], entries: Entry[]): string {
  const cols = csvColumns(columns);
  const rows: string[][] = [["Nombre", ...cols.map((c) => c.label)]];
  for (const entry of entries) {
    rows.push([guard(entry.title), ...cols.map((c) => cellValue(c, entry))]);
  }
  return toCsv(rows);
}
