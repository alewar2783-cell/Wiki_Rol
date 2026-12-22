import { z } from "zod";
import { type SheetDefinition, sheetDefinitionSchema } from "@/lib/sheets/definition";
import type { EffectRecipe } from "@/lib/sheets/effects-recipe";
import { cleanDefinition, plainText, type Removed } from "./clean";

// El archivo de plantillas: un .json con número de formato y una lista. Cada plantilla dice su tipo («sheet»; más
// adelante, «page»): sumar un tipo es agregar su lector en `readTemplate`, sin cambiar el sobre. No lleva
// identificadores, imágenes, el nombre del mundo ni nada de fichas reales.

export const TEMPLATE_FILE_FORMAT = "wiki-rol/plantillas";
export const TEMPLATE_FILE_VERSION = 1;
export const TEMPLATE_FILE_NAME = "plantillas.json";
export const MAX_TEMPLATE_FILE_BYTES = 1_000_000;
export const MAX_TEMPLATES_PER_FILE = 20;
export const MAX_TEMPLATE_MODULES = 60;
export const MAX_TEMPLATE_FIELDS = 500;
export const MAX_TEMPLATE_NAME = 120;

const templateName = z
  .string()
  .transform((name) => plainText(name).trim())
  .pipe(z.string().min(1).max(MAX_TEMPLATE_NAME));

const sheetEntrySchema = z.object({
  type: z.literal("sheet"),
  name: templateName,
  kind: z.enum(["character", "mini"]),
  definition: z.unknown(),
});

/** Una plantilla de ficha lista para entrar. */
export type SheetTemplateFile = {
  type: "sheet";
  name: string;
  kind: "character" | "mini";
  definition: SheetDefinition;
};
export type TemplateFileEntry = SheetTemplateFile;

/** Lo que hay que saber de cada plantilla del archivo antes de importarla. */
export type ReadEntry =
  | { ok: true; template: TemplateFileEntry; removed: Removed[] }
  | {
      ok: false;
      /** Vacío si ni el nombre se pudo leer. */
      name: string;
      reason: "unknownType" | "tooLarge" | "invalid";
      /** El motivo escrito por el validador de la ficha, si lo hay. */
      detail?: string;
    };

export type FileProblem = "tooBig" | "notJson" | "notOurs" | "newer" | "empty" | "tooMany";
export type ReadResult = { ok: true; entries: ReadEntry[] } | { ok: false; problem: FileProblem };

const byteLength = (text: string) => new TextEncoder().encode(text).length;

function readTemplate(raw: unknown): ReadEntry {
  const loose = z.object({ type: z.unknown(), name: templateName.catch("") }).safeParse(raw);
  const name = loose.success ? loose.data.name : "";
  if (loose.success && typeof loose.data.type === "string" && loose.data.type !== "sheet")
    return { ok: false, name, reason: "unknownType" };
  const entry = sheetEntrySchema.safeParse(raw);
  if (!entry.success) return { ok: false, name, reason: "invalid" };

  const { kind } = entry.data;
  const { definition, removed } = cleanDefinition(entry.data.definition, { texts: true, kind });
  const parsed = sheetDefinitionSchema.safeParse(definition);
  if (!parsed.success) {
    // (los mensajes propios están en español; los de la librería, no)
    const detail = parsed.error.issues.find((issue) => issue.code === "custom")?.message;
    return { ok: false, name, reason: "invalid", ...(detail ? { detail } : {}) };
  }
  const { modules } = parsed.data;
  const fields = modules.reduce((total, module) => total + module.fields.length, 0);
  if (modules.length > MAX_TEMPLATE_MODULES || fields > MAX_TEMPLATE_FIELDS)
    return { ok: false, name, reason: "tooLarge" };
  return {
    ok: true,
    template: { type: "sheet", name: entry.data.name, kind, definition: parsed.data },
    removed,
  };
}

const envelopeSchema = z.object({
  format: z.literal(TEMPLATE_FILE_FORMAT),
  version: z.number().int().min(1),
  templates: z.unknown(),
});

/** Lee un archivo de plantillas, propio o ajeno. Una plantilla mala no impide que entren las demás. */
export function readTemplateFile(text: string): ReadResult {
  if (byteLength(text) > MAX_TEMPLATE_FILE_BYTES) return { ok: false, problem: "tooBig" };
  let raw: unknown;
  try {
    raw = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    return { ok: false, problem: "notJson" };
  }
  const envelope = envelopeSchema.safeParse(raw);
  if (!envelope.success) return { ok: false, problem: "notOurs" };
  if (envelope.data.version > TEMPLATE_FILE_VERSION) return { ok: false, problem: "newer" };
  const { templates } = envelope.data;
  if (!Array.isArray(templates)) return { ok: false, problem: "notOurs" };
  if (templates.length === 0) return { ok: false, problem: "empty" };
  if (templates.length > MAX_TEMPLATES_PER_FILE) return { ok: false, problem: "tooMany" };
  return { ok: true, entries: templates.map(readTemplate) };
}

export type SheetTemplateSource = {
  name: string;
  kind: "character" | "mini";
  definition: unknown;
};

/** Arma el archivo. `removed` dice, plantilla por plantilla, qué se quedó en el mundo de origen. */
export function buildTemplateFile(
  sources: readonly SheetTemplateSource[],
  { texts }: { texts: boolean },
): { text: string; removed: Removed[][] } {
  const cleaned = sources.map((source) => ({
    source,
    ...cleanDefinition(source.definition, { texts, kind: source.kind }),
  }));
  const text = JSON.stringify(
    {
      format: TEMPLATE_FILE_FORMAT,
      version: TEMPLATE_FILE_VERSION,
      templates: cleaned.map(({ source, definition }) => ({
        type: "sheet",
        name: source.name,
        kind: source.kind,
        definition,
      })),
    },
    null,
    1,
  );
  return { text, removed: cleaned.map((one) => one.removed) };
}

const comparable = (name: string) => name.trim().toLocaleLowerCase("es");

/** Un nombre libre: si «Lugar» ya está, «Lugar (2)». Importar nunca reemplaza. */
export function freeName(name: string, taken: readonly string[]): string {
  const used = new Set(taken.map(comparable));
  if (!used.has(comparable(name))) return name;
  const base = name.replace(/ \(\d{1,4}\)$/, "");
  for (let number = 2; ; number += 1) {
    const suffix = ` (${number})`;
    const candidate = `${base.slice(0, MAX_TEMPLATE_NAME - suffix.length).trimEnd()}${suffix}`;
    if (!used.has(comparable(candidate))) return candidate;
  }
}

/** Los estados con efectos de un tipo que la receta del mundo no tiene: entran, pero no cambian nada. */
export function idleEffects(definition: SheetDefinition, recipe: EffectRecipe): string[] {
  const steps = new Set(recipe.steps.map((step) => step.key));
  return definition.modules
    .flatMap((module) => module.fields)
    .filter((field) => field.config?.effects?.some((effect) => !steps.has(effect.step)))
    .map((field) => field.label);
}

/** Los campos que traen un texto ya escrito. */
export function fieldsWithText(definition: SheetDefinition): string[] {
  return definition.modules
    .flatMap((module) => module.fields)
    .filter((field) => field.kind === "text" && field.default?.text)
    .map((field) => field.label);
}
