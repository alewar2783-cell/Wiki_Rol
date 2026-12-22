import { fieldValueSchema } from "@/lib/sheets/definition";
import { type Note, toNotes } from "./split-notes";
import {
  aiResponseSchema,
  FORMAT_ID,
  IMPORT_LIMITS,
  type ImportKind,
  newFieldSchema,
  objectSchema,
  type ImportObject,
} from "./format";

// Valida lo que devuelve la IA (texto → líneas listas para la vista previa). Todo lo que viene es
// dato: nunca se interpreta ni se muestra como HTML. Los errores fatales no guardan nada; los de una
// línea la marcan (y la vista previa bloqueará guardar hasta quitarla: todo o nada).

/** Los campos que esta ficha deja importar (el armado del archivo y el validador usan la misma lista). */
export type ImportTarget = {
  key: string;
  kind: ImportKind;
  /** Un dato numérico del molde que la ficha todavía no tiene. */
  missing?: boolean;
};

export type ImportFatal =
  | "too_big"
  | "invalid_json"
  | "not_an_object"
  | "unknown_format"
  | "wrong_sheet"
  | "bad_shape"
  | "too_many_values"
  | "too_many_notes";

/** Qué parte de la respuesta falló (para decirle al jugador dónde mirar). */
export type ShapePart =
  "formato" | "ficha_id" | "valores" | "nuevos" | "notas" | "objetos" | "clave_extra" | "otra";

export type ValueLine = {
  key: string;
  kind: ImportKind;
  value: Record<string, unknown>;
  /** El valor no corresponde al tipo del campo. */
  invalid: boolean;
  /** Lo que escribió la IA, tal cual (para pasarlo a Notas si no sirve). */
  raw: unknown;
};

export type NewLine = {
  ref: string | null;
  name: string;
  kind: ImportKind | null;
  value: Record<string, unknown> | null;
  invalid: boolean;
  raw: unknown;
};

/** Un objeto del inventario. `invalid`: forma mala, o sin `ref` / `ref` repetido (va a «Para revisar»). */
export type ObjectLine = {
  ref: string | null;
  name: string;
  object: ImportObject | null;
  invalid: boolean;
  raw: unknown;
};

export type ParsedImport = {
  values: ValueLine[];
  /** Claves que no están en el molde visible: oculta, archivada o inexistente se ven igual. */
  unknown: string[];
  /** Lo mismo con su valor (recortado: es texto de la IA), para pasarlo a Notas. */
  unknownEntries: { key: string; raw: unknown }[];
  newFields: NewLine[];
  objects: ObjectLine[];
  /** El nombre de la tanda que puso la IA, si lo puso. */
  batch: string | null;
  /** Siempre una lista: un texto largo ya viene partido en notas de hasta 20 000. */
  notes: Note[];
  /** Alguna línea es inválida: no se puede guardar hasta quitarla. */
  hasErrors: boolean;
};

export type ImportResult =
  | { ok: true; value: ParsedImport }
  | {
      ok: false;
      error: ImportFatal;
      /** Solo en `bad_shape`: la parte que falló y, si es una clave de más, su nombre (recortado). */
      part?: ShapePart;
      detail?: string;
    };

const fail = (
  error: ImportFatal,
  extra: { part?: ShapePart; detail?: string } = {},
): ImportResult => ({
  ok: false,
  error,
  ...extra,
});

const partOf = (name: unknown): ShapePart =>
  name === "formato" ||
  name === "ficha_id" ||
  name === "valores" ||
  name === "nuevos" ||
  name === "notas" ||
  name === "objetos"
    ? name
    : "otra";

/** Las IAs suelen envolver el JSON en un bloque de código: se acepta. */
function stripFence(text: string): string {
  const trimmed = text.replace(/^\uFEFF/, "").trim();
  const fenced = /^```[a-zA-Z]*\s*\n([\s\S]*?)\n?```$/.exec(trimmed);
  return fenced?.[1]?.trim() ?? trimmed;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Una clave que se muestra de vuelta, recortada: es texto de la IA, no de confianza. */
const shortKey = (key: string) => (key.length > 60 ? `${key.slice(0, 60)}…` : key);

export function parseAiResponse(
  text: string,
  context: { sheetId: string; targets: readonly ImportTarget[] },
): ImportResult {
  if (new TextEncoder().encode(text).length > IMPORT_LIMITS.fileBytes) return fail("too_big");
  let json: unknown;
  try {
    json = JSON.parse(stripFence(text));
  } catch {
    return fail("invalid_json");
  }
  if (!isObject(json)) return fail("not_an_object");
  if (json.formato !== FORMAT_ID) return fail("unknown_format");
  const shape = aiResponseSchema.safeParse(json);
  if (!shape.success) {
    const issue = shape.error.issues[0];
    if (issue?.code === "unrecognized_keys") {
      return fail("bad_shape", {
        part: "clave_extra",
        detail: shortKey(String(issue.keys[0] ?? "")),
      });
    }
    return fail("bad_shape", { part: partOf(issue?.path[0]) });
  }
  if (shape.data.ficha_id.toLowerCase() !== context.sheetId.toLowerCase())
    return fail("wrong_sheet");
  const entries = Object.entries(shape.data.valores);
  if (entries.length > IMPORT_LIMITS.values) return fail("too_many_values");

  const notes = toNotes(shape.data.notas);
  if (notes.length > IMPORT_LIMITS.notes) return fail("too_many_notes");

  const targets = new Map(context.targets.map((target) => [target.key, target.kind]));
  const values: ValueLine[] = [];
  const unknown: string[] = [];
  const unknownEntries: { key: string; raw: unknown }[] = [];
  for (const [key, raw] of entries) {
    const kind = targets.get(key);
    if (!kind) {
      unknown.push(shortKey(key));
      unknownEntries.push({ key: shortKey(key), raw });
      continue;
    }
    const parsed = fieldValueSchema(kind).safeParse(raw);
    values.push({
      key,
      kind,
      value: parsed.success ? (parsed.data as Record<string, unknown>) : {},
      invalid: !parsed.success,
      raw,
    });
  }

  const newFields: NewLine[] = shape.data.nuevos.map((raw) => {
    const item = newFieldSchema.safeParse(raw);
    if (!item.success) {
      const name = isObject(raw) && typeof raw.nombre === "string" ? raw.nombre.slice(0, 60) : "";
      return { ref: null, name, kind: null, value: null, invalid: true, raw };
    }
    const parsed = fieldValueSchema(item.data.tipo).safeParse(item.data.valor);
    return {
      ref: item.data.ref ?? null,
      name: item.data.nombre,
      kind: item.data.tipo,
      value: parsed.success ? (parsed.data as Record<string, unknown>) : null,
      invalid: !parsed.success,
      raw,
    };
  });

  const seenRefs = new Set<string>();
  const objects: ObjectLine[] = shape.data.objetos.map((raw) => {
    const item = objectSchema.safeParse(raw);
    if (!item.success) {
      const name = isObject(raw) && typeof raw.nombre === "string" ? raw.nombre.slice(0, 60) : "";
      return { ref: null, name, object: null, invalid: true, raw };
    }
    // Un `ref` repetido en el mismo archivo: el primero entra, los demás quedan para revisar
    const repeated = seenRefs.has(item.data.ref);
    seenRefs.add(item.data.ref);
    return {
      ref: item.data.ref,
      name: item.data.nombre,
      object: item.data,
      invalid: repeated,
      raw,
    };
  });

  return {
    ok: true,
    value: {
      objects,
      values,
      unknown,
      unknownEntries,
      newFields,
      batch: shape.data.tanda?.trim() || null,
      notes,
      hasErrors:
        values.some((line) => line.invalid) ||
        newFields.some((line) => line.invalid) ||
        objects.some((line) => line.invalid),
    },
  };
}
