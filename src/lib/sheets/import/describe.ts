import { splitText, type Note } from "./split-notes";

// Cómo se muestra un valor en la vista previa y cómo se pasa a Notas una línea que no entró.
// Todo es texto plano: lo que escribió la IA nunca se interpreta.

const num = (value: unknown) => (typeof value === "number" ? String(value) : "?");

/** Un valor de campo, corto y legible: «16», «7 / 10», «2 / 8», «1d8+3», «sí». */
export function describeValue(
  kind: string | undefined,
  value: Record<string, unknown> | undefined,
  texts: { yes: string; no: string; empty: string },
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
        ? value.text.length > 140
          ? `${value.text.slice(0, 140)}…`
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
