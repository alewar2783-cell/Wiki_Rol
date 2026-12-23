import type { Calendar } from "@/engines/calendar";
import { es } from "@/i18n/es";
import { docOf, plainText } from "@/lib/blocks/plain-text";
import { valueText as formatValue } from "@/lib/infobox/values";

// Convierte los cambios de un punto de guardado (filas "antes/después" de audit_log) en
// frases para leer en el historial (AUDIT-04): "Cambiado · Texto: «hola» → «adiós»".

type Row = Record<string, unknown>;

/** Un cambio tal como llega de get_page_history. */
export type RawChange = {
  table: string;
  op: "insert" | "update" | "delete";
  row_id: string;
  old: Row | null;
  new: Row | null;
  /** Solo en valores de la Infobox: la propiedad a la que pertenecen. */
  property?: {
    label: string;
    type: string;
    config: Row | null;
    /** Fecha: lo agrega getPageHistory. null = borrado; sin pasar = no disponible. */
    calendar?: Calendar | null;
  } | null;
};

export type ChangeAction = "added" | "edited" | "removed" | "restored" | "moved" | "visibility";

export type ChangeSummary = {
  action: ChangeAction;
  /** Qué cambió: "Texto", "Título 1", "Propiedad «Rango»"… */
  subject: string;
  before: string | null;
  after: string | null;
};

const MAX_TEXT = 80;

const asRow = (value: unknown): Row =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Row) : {};

function shorten(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return es.savePoints.targets.untitled;
  return clean.length > MAX_TEXT ? `${clean.slice(0, MAX_TEXT - 1)}…` : clean;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** El texto de un bloque: lo escrito, o el pie de una imagen. */
function blockText(row: Row | null): string | null {
  if (!row) return null;
  const content = asRow(row.content);
  if (row.type === "image") {
    const caption = typeof content.caption === "string" ? content.caption : "";
    return caption ? shorten(caption) : es.savePoints.targets.image_value;
  }
  if (row.type === "panel")
    return typeof content.title === "string" ? shorten(content.title) : null;
  if (row.type === "divider" || row.type === "columns" || row.type === "column") return null;
  return shorten(plainText(docOf(content)));
}

/** Un valor de la Infobox como texto, según el tipo de su propiedad. */
function valueText(value: unknown, property: RawChange["property"]): string | null {
  const row = asRow(value);
  switch (property?.type) {
    case "text":
      return typeof row.text === "string" ? shorten(row.text) : null;
    case "number":
      return typeof row.number === "number" ? row.number.toLocaleString("es") : null;
    case "checkbox":
      return row.checked === true ? es.infobox.yes : es.infobox.no;
    case "select": {
      const options = asRow(property.config).options;
      const option = Array.isArray(options)
        ? options.map(asRow).find((item) => item.id === row.option_id)
        : undefined;
      return typeof option?.label === "string" ? option.label : null;
    }
    case "image":
      return row.asset_id ? es.savePoints.targets.image_value : null;
    case "date":
      return formatValue("date", [], row, undefined, property.calendar);
    default:
      return null;
  }
}

/** Qué le pasó a una fila que existía antes y después (update). */
function updateAction(oldRow: Row, newRow: Row, contentKeys: string[]): ChangeAction {
  if (!oldRow.deleted_at && newRow.deleted_at) return "removed";
  if (oldRow.deleted_at && !newRow.deleted_at) return "restored";
  if (contentKeys.some((key) => !same(oldRow[key], newRow[key]))) return "edited";
  if (
    !same(oldRow.parent_block_id, newRow.parent_block_id) ||
    !same(oldRow.parent_id, newRow.parent_id)
  )
    return "moved";
  if (!same(oldRow.position, newRow.position)) return "moved";
  if (!same(oldRow.visibility, newRow.visibility) || !same(oldRow.visible_to, newRow.visible_to))
    return "visibility";
  return "edited";
}

function actionOf(change: RawChange, contentKeys: string[]): ChangeAction {
  if (change.op === "insert") return "added";
  if (change.op === "delete") return "removed";
  return updateAction(asRow(change.old), asRow(change.new), contentKeys);
}

export function summarizeChange(change: RawChange): ChangeSummary | null {
  const { targets } = es.savePoints;
  switch (change.table) {
    case "blocks": {
      const action = actionOf(change, ["content", "type", "props"]);
      const type = String((change.new ?? change.old)?.type ?? "");
      const oldType = String(change.old?.type ?? type);
      const subject =
        oldType !== type
          ? `${es.blocks.types[oldType] ?? oldType} → ${es.blocks.types[type] ?? type}`
          : (es.blocks.types[type] ?? type);
      const before = blockText(change.old);
      const after = blockText(change.new);
      if (action === "added") return { action, subject, before: null, after };
      if (action === "removed") return { action, subject, before, after: null };
      if (action === "edited" && before !== after) return { action, subject, before, after };
      return { action, subject, before: null, after: after ?? before };
    }
    case "pages": {
      const action = actionOf(change, ["title"]);
      if (action === "edited") {
        const before = typeof change.old?.title === "string" ? change.old.title : null;
        const after = typeof change.new?.title === "string" ? change.new.title : null;
        if (before === after) return null; // p. ej. solo cambió la fecha de edición
        return { action, subject: targets.title, before, after };
      }
      return {
        action,
        subject: targets.page,
        before: null,
        after: String((change.new ?? change.old)?.title ?? ""),
      };
    }
    case "property_definitions": {
      const action = actionOf(change, ["label", "type", "config", "section"]);
      const label = String((change.new ?? change.old)?.label ?? "");
      const oldLabel = String(change.old?.label ?? label);
      if (action === "edited" && oldLabel !== label)
        return { action, subject: targets.property, before: oldLabel, after: label };
      return { action, subject: `${targets.property} «${label}»`, before: null, after: null };
    }
    case "page_property_values": {
      const action = actionOf(change, ["value"]);
      const subject = change.property?.label
        ? `${targets.property} «${change.property.label}»`
        : targets.property;
      const before = change.old ? valueText(change.old.value, change.property) : null;
      const after = change.new ? valueText(change.new.value, change.property) : null;
      if (action === "added" || action === "edited")
        return { action: before === null ? "added" : "edited", subject, before, after };
      return { action, subject, before, after: null };
    }
    case "infobox_images": {
      const action = actionOf(change, ["label", "asset_id", "caption"]);
      const label = String((change.new ?? change.old)?.label ?? "");
      return { action, subject: `${targets.image} «${label}»`, before: null, after: null };
    }
    default:
      return null;
  }
}

/** Todos los cambios legibles de un punto, sin los que no dicen nada. */
export function summarizeChanges(changes: RawChange[]): ChangeSummary[] {
  return changes.flatMap((change) => summarizeChange(change) ?? []);
}
