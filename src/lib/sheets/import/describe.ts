import { splitText, type Note } from "./split-notes";

// Cómo se muestra un valor en la vista previa y cómo se pasa a Notas una línea que no entró.
// Todo es texto plano: lo que escribió la IA nunca se interpreta.

const num = (value: unknown) => (typeof value === "number" ? String(value) : "?");

/** Un valor de campo, corto y legible: «16», «7 / 10», «2 / 8», «1d8+3», «sí». `max`: desde dónde se corta un texto. */
export function describeValue(
  kind: string | undefined,
  value: Record<string, unknown> | undefined,
  texts: { yes: string; no: string; empty: string },
  max = 140,
): string {
  if (!value) return texts.empty;
  switch (kind) {
    case "number": {
      const base = num(value.number);
      return typeof value.override === "number" ? `${base} (corregido a ${value.override})` : base;
    }
    case "dice":
      return typeof value.notation === "string" && value.notation ? value.notation : texts.empty;
    case "text":
      return typeof value.text === "string" && value.text !== ""
        ? value.text.length > max
          ? `${value.text.slice(0, max)}…`
          : value.text
        : texts.empty;
    case "checkbox":
      return value.checked === true ? texts.yes : texts.no;
    case "status":
      return value.on === true ? texts.yes : texts.no;
    case "resource":
      return `${num(value.current)} / ${num(value.max)}`;
    case "training":
      return `${num(value.current)} / ${num(value.target)}`;
    default:
      return texts.empty;
  }
}

/** El texto de una línea dudosa, para guardarla en una nota sin perder nada. */
export function reviewNote(title: string, raw: unknown): Note[] {
  let body: string;
  try {
    body = typeof raw === "string" ? raw : (JSON.stringify(raw, null, 2) ?? "");
  } catch {
    body = "";
  }
  return splitText(title.slice(0, 120), body);
}

/** Un objeto, corto: «2 unidades · Poli, Arma · Raro · equipado · 5 usos». */
export function describeObject(
  object: Record<string, unknown> | undefined,
  texts: { units: (count: number) => string; equipped: string; uses: (count: number) => string },
): string {
  if (!object) return "";
  const parts: string[] = [];
  if (typeof object.cantidad === "number") parts.push(texts.units(object.cantidad));
  if (Array.isArray(object.tipos) && object.tipos.length > 0)
    parts.push(object.tipos.filter((type) => typeof type === "string").join(", "));
  if (typeof object.rareza === "string" && object.rareza) parts.push(object.rareza);
  if (object.equipado === true) parts.push(texts.equipped);
  if (typeof object.usos === "number") parts.push(texts.uses(object.usos));
  return parts.filter(Boolean).join(" · ");
}

const objectFields = [
  "nombre",
  "cantidad",
  "tipos",
  "rareza",
  "equipado",
  "usos",
  "efectos",
  "espacio",
  "costo_espacio",
] as const;
export type ObjectField = (typeof objectFields)[number];

const plain = (value: unknown, texts: { yes: string; no: string; empty: string }, max: number) => {
  if (value === null || value === undefined || value === "") return texts.empty;
  if (typeof value === "boolean") return value ? texts.yes : texts.no;
  if (Array.isArray(value)) return value.length === 0 ? texts.empty : value.join(", ");
  const text = String(value);
  return text.length > max ? `${text.slice(0, max)}…` : text;
};

/** Todo lo que trae un objeto nuevo, entero: «Cantidad: 2». El nombre va aparte. */
export function listObject(
  object: Record<string, unknown> | undefined,
  labels: Record<ObjectField, string>,
  texts: { yes: string; no: string; empty: string },
): string[] {
  return objectFields
    .filter((field) => field !== "nombre")
    .map((field) => ({ field, text: plain(object?.[field], texts, Number.POSITIVE_INFINITY) }))
    .filter(({ text }) => text !== texts.empty)
    .map(({ field, text }) => `${labels[field]}: ${text}`);
}

/** Qué cambia de un objeto que ya estaba: «Cantidad: 1 → 4». Solo lo que cambia. */
export function diffObject(
  before: Record<string, unknown> | undefined,
  after: Record<string, unknown> | undefined,
  labels: Record<ObjectField, string>,
  texts: { yes: string; no: string; empty: string },
  max = 80,
): string[] {
  if (!before || !after) return [];
  return objectFields
    .filter(
      (field) => JSON.stringify(before[field] ?? null) !== JSON.stringify(after[field] ?? null),
    )
    .map(
      (field) =>
        `${labels[field]}: ${plain(before[field], texts, max)} → ${plain(after[field], texts, max)}`,
    );
}
