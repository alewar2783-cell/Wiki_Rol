import { fieldValueSchema } from "@/lib/sheets/definition";
import {
  aiResponseSchema,
  FORMAT_ID,
  IMPORT_LIMITS,
  type ImportKind,
  newFieldSchema,
} from "./format";

// Valida lo que devuelve la IA (texto → líneas listas para la vista previa). Todo lo que viene es
// dato: nunca se interpreta ni se muestra como HTML. Los errores fatales no guardan nada; los de una
// línea la marcan (y la vista previa bloqueará guardar hasta quitarla: todo o nada).

/** Los campos que esta ficha deja importar (el armado del archivo y el validador usan la misma lista). */
export type ImportTarget = { key: string; kind: ImportKind };

export type ImportFatal =
  | "too_big"
  | "invalid_json"
  | "not_an_object"
  | "unknown_format"
  | "wrong_sheet"
  | "bad_shape"
  | "too_many_values";

export type ValueLine = {
  key: string;
  kind: ImportKind;
  value: Record<string, unknown>;
  /** El valor no corresponde al tipo del campo. */
  invalid: boolean;
};

export type NewLine = {
  name: string;
  kind: ImportKind | null;
  value: Record<string, unknown> | null;
  invalid: boolean;
};

export type ParsedImport = {
  values: ValueLine[];
  /** Claves que no están en el molde visible: oculta, archivada o inexistente se ven igual. */
  unknown: string[];
  newFields: NewLine[];
  notes: string;
  /** Alguna línea es inválida: no se puede guardar hasta quitarla. */
  hasErrors: boolean;
};

export type ImportResult = { ok: true; value: ParsedImport } | { ok: false; error: ImportFatal };

const fail = (error: ImportFatal): ImportResult => ({ ok: false, error });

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
  if (!shape.success) return fail("bad_shape");
  if (shape.data.ficha_id.toLowerCase() !== context.sheetId.toLowerCase())
    return fail("wrong_sheet");
  const entries = Object.entries(shape.data.valores);
  if (entries.length > IMPORT_LIMITS.values) return fail("too_many_values");

  const targets = new Map(context.targets.map((target) => [target.key, target.kind]));
  const values: ValueLine[] = [];
  const unknown: string[] = [];
  for (const [key, raw] of entries) {
    const kind = targets.get(key);
    if (!kind) {
      unknown.push(shortKey(key));
      continue;
    }
    const parsed = fieldValueSchema(kind).safeParse(raw);
    values.push({
      key,
      kind,
      value: parsed.success ? (parsed.data as Record<string, unknown>) : {},
      invalid: !parsed.success,
    });
  }

  const newFields: NewLine[] = shape.data.nuevos.map((raw) => {
    const item = newFieldSchema.safeParse(raw);
    if (!item.success) {
      const name = isObject(raw) && typeof raw.nombre === "string" ? raw.nombre.slice(0, 60) : "";
      return { name, kind: null, value: null, invalid: true };
    }
    const parsed = fieldValueSchema(item.data.tipo).safeParse(item.data.valor);
    return {
      name: item.data.nombre,
      kind: item.data.tipo,
      value: parsed.success ? (parsed.data as Record<string, unknown>) : null,
      invalid: !parsed.success,
    };
  });

  return {
    ok: true,
    value: {
      values,
      unknown,
      newFields,
      notes: shape.data.notas,
      hasErrors: values.some((line) => line.invalid) || newFields.some((line) => line.invalid),
    },
  };
}
