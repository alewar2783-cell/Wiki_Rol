import { counterOf, formatResult, progressOf, statusItemsOf } from "@/lib/sheet/sheet";

// Ayudas sin estado para las sesiones de juego (F5.6): cuándo se da por cerrada una sesión
// automática, cómo se cuenta un cambio de ficha en el informe y qué cambió en una entrada de la
// auditoría.

/** Una sesión automática se cierra sola tras 3 h sin actividad (AUDIT-05). */
export const IDLE_MS = 3 * 60 * 60 * 1000;

/**
 * Cuándo terminó una sesión. La base de datos cierra las automáticas "tarde" (con la siguiente
 * actividad de la partida); aquí ya se dan por cerradas a la hora de su última actividad.
 */
export function sessionEnd(
  session: { endedAt: string | null; auto: boolean; lastActivityAt: string },
  now: number = Date.now(),
): string | null {
  if (session.endedAt) return session.endedAt;
  if (session.auto && now - Date.parse(session.lastActivityAt) > IDLE_MS) {
    return session.lastActivityAt;
  }
  return null;
}

type Content = Record<string, unknown>;
const asContent = (value: unknown): Content =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Content) : {};

/** El valor de un campo de ficha modular, en palabras. */
function fieldValueText(kind: unknown, value: unknown): string {
  const read = asContent(value);
  const number = (raw: unknown) => (typeof raw === "number" ? formatResult(raw) : null);
  switch (kind) {
    case "number":
      return number(read.override) ?? number(read.number) ?? "—";
    case "resource":
      return `${number(read.current) ?? "—"}/${number(read.max) ?? "—"}`;
    case "training":
      return `${number(read.current) ?? "—"}/${number(read.target) ?? "?"}`;
    case "dice":
      return typeof read.notation === "string" && read.notation ? read.notation : "—";
    case "text":
      return typeof read.text === "string" && read.text ? read.text : "—";
    case "slot":
      return number(read.capacity) ?? "—";
    default:
      return "—";
  }
}

/** Un cambio de valor de una ficha, en palabras: "Vida: 10 → 7", "Envenenada: sí". */
export function describeSheetChange(type: string, before: unknown, after: unknown): string[] {
  const old = asContent(before);
  const now = asContent(after);
  if (type === "sheet_field") {
    const label = now.label ?? old.label ?? "?";
    const value = asContent(now.value);
    if (now.kind === "status") return [`${label}: ${value.on ? "sí" : "no"}`];
    if (now.kind === "checkbox") return [`${label}: ${value.checked ? "sí" : "no"}`];
    return [
      `${label}: ${fieldValueText(old.kind, old.value)} → ${fieldValueText(now.kind, value)}`,
    ];
  }
  if (type === "counter" || type === "progress") {
    const read = type === "counter" ? counterOf : progressOf;
    const from = read(old);
    const to = read(now);
    return [
      `${to.label || from.label || "?"}: ${formatResult(from.value)} → ${formatResult(to.value)}`,
    ];
  }
  if (type === "status_list") {
    const was = new Map(statusItemsOf(old).map((item) => [item.key || item.label, item.on]));
    return statusItemsOf(now)
      .filter((item) => was.get(item.key || item.label) !== item.on)
      .map((item) => `${item.label || item.key}: ${item.on ? "sí" : "no"}`);
  }
  return [];
}

/** Columnas que no dicen nada a una persona (se calculan solas o son internas). */
const NOISE = new Set([
  "id",
  "world_id",
  "page_id",
  "created_at",
  "updated_at",
  "updated_by",
  "created_by",
  "eff_visibility",
  "eff_visible_to",
  "eff_owner_user_id",
  "search_text",
  "position",
]);

const show = (value: unknown): string => {
  if (value === null || value === undefined) return "—";
  const text = typeof value === "string" ? value : JSON.stringify(value);
  return text.length > 80 ? `${text.slice(0, 79)}…` : text;
};

/** Qué columnas cambió una entrada de la auditoría, con su valor de antes y de después. */
export function auditChanges(
  oldRow: unknown,
  newRow: unknown,
): { field: string; before: string; after: string }[] {
  const old = asContent(oldRow);
  const now = asContent(newRow);
  const fields = [...new Set([...Object.keys(old), ...Object.keys(now)])].filter(
    (field) => !NOISE.has(field),
  );
  return fields
    .filter((field) => JSON.stringify(old[field]) !== JSON.stringify(now[field]))
    .map((field) => ({ field, before: show(old[field]), after: show(now[field]) }));
}

/** Una línea del informe ya escrita ("18:42 · Lyra (Ana) · Ataque: 17"). */
export type ReportLine = { time: string; text: string };

/**
 * El informe como texto plano, para pegarlo en el resumen de la sesión (o dárselo a una IA):
 * un título por apartado y una línea por cosa.
 */
export function reportText(
  title: string,
  sections: { heading: string; lines: ReportLine[] }[],
): string {
  const parts = [title];
  for (const section of sections) {
    if (section.lines.length === 0) continue;
    parts.push(
      "",
      `## ${section.heading}`,
      ...section.lines.map((line) => `- ${line.time} · ${line.text}`),
    );
  }
  return parts.join("\n");
}
