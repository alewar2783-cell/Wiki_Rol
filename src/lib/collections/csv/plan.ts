import { es } from "@/i18n/es";
import { MAX_RELATED_PAGES, parsePropertyValue } from "@/lib/infobox/schema";
import { normalize } from "@/lib/links/mentions";
import type { Column } from "../table";

export type ImportContext = {
  columns: Column[];
  entries: { id: string; title: string }[];
  /** Páginas del mundo, para resolver las relaciones por título. */
  pages: { id: string; title: string }[];
};

export type PlannedRow = {
  line: number;
  title: string;
  entryId: string | null;
  cells: { columnId: string; type: Column["type"]; value: Record<string, unknown> }[];
  problems: string[];
};

export type ImportPlan = {
  create: PlannedRow[];
  update: PlannedRow[];
  skipped: { line: number; reason: string }[];
  ignoredColumns: string[];
};

/** Quita el ' que el export pone delante de lo que una planilla leería como fórmula. */
function unguard(text: string): string {
  return /^'[=+\-@]/.test(text) ? text.slice(1) : text;
}

function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    map.set(k, [...(map.get(k) ?? []), item]);
  }
  return map;
}

type Found =
  { ok: true; id: string } | { ok: false; reason: "missing" | "ambiguous"; text: string };

/**
 * Parte el texto por el separador y empareja con los nombres conocidos, probando primero
 * la unión más larga: así un nombre que contiene el separador sigue funcionando.
 */
function matchList(text: string, sep: string, known: Map<string, { id: string }[]>): Found[] {
  // La celda ya viene sin espacios en las puntas: "Rey | " llega como "Rey |".
  const edge = sep.trim().replace(/[|]/g, "\\|");
  const clean = text.replace(new RegExp(`^(\\s*${edge})+|(${edge}\\s*)+$`, "g"), "");
  const tokens = clean.split(sep);
  const out: Found[] = [];
  let i = 0;
  while (i < tokens.length) {
    let done = false;
    for (let j = tokens.length; j > i && !done; j -= 1) {
      const candidate = tokens.slice(i, j).join(sep);
      const hits = known.get(normalize(candidate));
      if (!hits) continue;
      out.push(
        hits.length === 1
          ? { ok: true, id: hits[0]!.id }
          : { ok: false, reason: "ambiguous", text: candidate.trim() },
      );
      i = j;
      done = true;
    }
    if (!done) {
      // Un hueco ("Ágil, " o "Rey | ") no es un nombre: se ignora.
      if ((tokens[i] ?? "").trim() === "") {
        i += 1;
        continue;
      }
      out.push({ ok: false, reason: "missing", text: (tokens[i] ?? "").trim() });
      i += 1;
    }
  }
  return out;
}

const TRUE_WORDS = new Set(["si", "true", "1"]);
const FALSE_WORDS = new Set(["no", "false", "0"]);

type Parsed = { value: Record<string, unknown> } | { problem: string };

type Index = Map<string, { id: string }[]>;

function parseCell(column: Column, raw: string, optionIndex: Index, pageIndex: Index): Parsed {
  const t = es.csv.plan;
  const label = column.label;
  switch (column.type) {
    case "text":
      return { value: { text: raw } };
    case "number": {
      if (!/^-?\d+([.,]\d+)?$/.test(raw)) return { problem: t.invalidNumber(label, raw) };
      return { value: { number: Number(raw.replace(",", ".")) } };
    }
    case "checkbox": {
      const word = normalize(raw);
      if (TRUE_WORDS.has(word)) return { value: { checked: true } };
      if (FALSE_WORDS.has(word)) return { value: { checked: false } };
      return { problem: t.invalidCheckbox(label, raw) };
    }
    case "date": {
      if (!/^-?\d+$/.test(raw)) return { problem: t.invalidDay(label, raw) };
      return { value: { day: Number(raw), precision: "day" } };
    }
    case "select": {
      const hits = optionIndex.get(normalize(raw));
      if (!hits) return { problem: t.missingOption(label, raw) };
      if (hits.length > 1) return { problem: t.ambiguousOption(label, raw) };
      return { value: { option_id: hits[0]!.id } };
    }
    case "multi_select": {
      const found = matchList(raw, ",", optionIndex);
      const wrong = found.find((f) => !f.ok);
      if (wrong && !wrong.ok) {
        return {
          problem:
            wrong.reason === "missing"
              ? t.missingOption(label, wrong.text)
              : t.ambiguousOption(label, wrong.text),
        };
      }
      const ids = [...new Set(found.flatMap((f) => (f.ok ? [f.id] : [])))];
      return { value: { option_ids: ids } };
    }
    case "relation": {
      const found = matchList(raw, " | ", pageIndex);
      const wrong = found.find((f) => !f.ok);
      if (wrong && !wrong.ok) {
        return {
          problem:
            wrong.reason === "missing"
              ? t.missingPage(label, wrong.text)
              : t.ambiguousPage(label, wrong.text),
        };
      }
      // El tope cuenta ids distintos: repetir un título no suma.
      const ids = [...new Set(found.flatMap((f) => (f.ok ? [f.id] : [])))];
      if (ids.length > MAX_RELATED_PAGES) {
        return { problem: t.tooManyPages(label, MAX_RELATED_PAGES, ids.length) };
      }
      return { value: { page_ids: ids } };
    }
    default:
      return { problem: t.unsupported(label, raw) };
  }
}

/** Calcula la vista previa de una importación; rows[0] es la cabecera y la primera fila de datos es la línea 2. */
export function planImport(context: ImportContext, rows: string[][]): ImportPlan {
  const header = rows[0] ?? [];
  const byLabel = new Map<string, Column>();
  for (const column of context.columns) {
    if (column.type === "image" || column.type === "audio") continue;
    const key = normalize(column.label);
    if (key !== "nombre" && !byLabel.has(key)) byLabel.set(key, column);
  }

  let nameIndex = -1;
  const mapped: { index: number; column: Column; options: Index }[] = [];
  const ignoredColumns: string[] = [];
  header.forEach((raw, index) => {
    const key = normalize(raw);
    if (key === "nombre" && nameIndex === -1) {
      nameIndex = index;
      return;
    }
    const column = byLabel.get(key);
    if (column && !mapped.some((m) => m.column.id === column.id))
      mapped.push({ index, column, options: groupBy(column.options, (o) => normalize(o.label)) });
    else if (raw.trim() !== "") ignoredColumns.push(raw);
  });
  if (nameIndex === -1) throw new Error("sin-nombre");

  const existing = groupBy(context.entries, (e) => normalize(e.title));
  const pageIndex = groupBy(context.pages, (p) => normalize(p.title));

  const parsed = rows.slice(1).flatMap((cells, i) => {
    if (cells.every((c) => c.trim() === "")) return [];
    const title = unguard((cells[nameIndex] ?? "").trim());
    return [{ line: i + 2, title, cells }];
  });
  const inCsv = groupBy(
    parsed.filter((r) => r.title !== ""),
    (r) => normalize(r.title),
  );

  const plan: ImportPlan = { create: [], update: [], skipped: [], ignoredColumns };
  for (const row of parsed) {
    if (row.title === "") {
      plan.skipped.push({ line: row.line, reason: es.csv.plan.noName });
      continue;
    }
    const key = normalize(row.title);
    if ((inCsv.get(key)?.length ?? 0) > 1) {
      plan.skipped.push({
        line: row.line,
        reason: es.csv.plan.duplicateInFile(row.title),
      });
      continue;
    }
    const matches = existing.get(key) ?? [];
    if (matches.length > 1) {
      plan.skipped.push({
        line: row.line,
        reason: es.csv.plan.duplicateExisting(row.title, matches.length),
      });
      continue;
    }
    const planned: PlannedRow = {
      line: row.line,
      title: row.title,
      entryId: matches[0]?.id ?? null,
      cells: [],
      problems: [],
    };
    for (const { index, column, options } of mapped) {
      const raw = unguard((row.cells[index] ?? "").trim());
      if (raw === "") continue;
      const result = parseCell(column, raw, options, pageIndex);
      if ("problem" in result) {
        planned.problems.push(result.problem);
        continue;
      }
      const check = parsePropertyValue(column.type, result.value);
      if (!check.success) {
        planned.problems.push(es.csv.plan.invalidValue(column.label, raw));
        continue;
      }
      planned.cells.push({ columnId: column.id, type: column.type, value: result.value });
    }
    (planned.entryId ? plan.update : plan.create).push(planned);
  }
  return plan;
}
