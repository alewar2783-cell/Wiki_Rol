import { fieldValueSchema, playerFieldKinds } from "@/lib/sheets/definition";
import type { SheetField, SheetView } from "@/lib/sheets/variables";
import { FORMAT_ID, type ImportKind, valueShapes } from "./format";
import type { ImportTarget } from "./validate";

// Arma el archivo que baja el jugador. Con LISTA PERMITIDA: de cada campo visible solo salen clave,
// nombre, tipo, forma del valor y valor. Nunca la fórmula (puede nombrar un campo oculto), ni la
// config completa, ni ids, ni si el campo está oculto. Y nada de lo que el dueño no ve.

const isImportKind = (kind: string): kind is ImportKind =>
  (playerFieldKinds as readonly string[]).includes(kind);

/**
 * Los campos que la IA puede completar: los que el dueño ve, no calculados por una fórmula y sin
 * espacios de equipo (`slot`). `get_sheet` ya no manda lo oculto al dueño; acá se repite por si
 * alguien llama con la ficha que ve el GM.
 */
export function importableFields(fields: readonly SheetField[]): SheetField[] {
  return fields.filter((field) => !field.isHidden && !field.formula && isImportKind(field.kind));
}

export function importTargets(fields: readonly SheetField[]): ImportTarget[] {
  return importableFields(fields).flatMap((field) =>
    isImportKind(field.kind)
      ? [{ key: field.key, kind: field.kind, ...(isMissing(field) ? { missing: true } : {}) }]
      : [],
  );
}

// Un documento (Word, Google Docs, Notion, Obsidian) casi nunca trae todos los números del molde. Los que
// faltan entran en 0: así se ven en la ficha y el combate tiene con qué contar.
const ZEROS: Partial<Record<ImportKind, Record<string, unknown>>> = {
  number: { number: 0 },
  dice: { notation: "0" },
  resource: { current: 0, max: 0 },
};

/** Un número, un dado o una barra del molde sin nada escrito. */
function isMissing(field: SheetField): boolean {
  const zero = isImportKind(field.kind) && ZEROS[field.kind];
  if (!zero || field.origin !== "template") return false;
  return Object.keys(zero).every((key) => (field.value[key] ?? "") === "");
}

/** El archivo que salió de un documento, con 0 en lo que falta. Lo que la ficha ya tiene no se toca. */
export function withZeros(
  file: Record<string, unknown>,
  targets: readonly ImportTarget[],
): Record<string, unknown> {
  const given = (file.valores ?? {}) as Record<string, unknown>;
  const zeros = Object.fromEntries(
    targets
      .filter(({ key, missing }) => missing && !Object.hasOwn(given, key))
      .map(({ key, kind }) => [key, ZEROS[kind]]),
  );
  return { ...file, valores: { ...given, ...zeros } };
}

export type SheetFile = {
  formato: typeof FORMAT_ID;
  ficha_id: string;
  personaje: string;
  instrucciones: string;
  molde: { clave: string; nombre: string; tipo: ImportKind; modulo: string; forma: object }[];
  valores: Record<string, Record<string, unknown>>;
  nuevos: [];
  notas: [];
};

/** Quien no es el dueño (el GM, un compañero) no puede bajar este archivo. */
export class NotOwnerError extends Error {}

export function buildSheetFile(sheet: SheetView, instructions: string): SheetFile {
  if (sheet.viewer !== "owner" || sheet.kind !== "character") throw new NotOwnerError();
  const moduleLabels = new Map(sheet.modules.map((module) => [module.id, module.label]));
  const molde: SheetFile["molde"] = [];
  const valores: SheetFile["valores"] = {};
  for (const field of importableFields(sheet.fields)) {
    if (!isImportKind(field.kind)) continue;
    molde.push({
      clave: field.key,
      nombre: field.label,
      tipo: field.kind,
      modulo: moduleLabels.get(field.moduleId) ?? "",
      forma: valueShapes[field.kind],
    });
    // Solo un valor que cumple su forma estricta: el resto de lo guardado no sale
    const value = fieldValueSchema(field.kind).safeParse(field.value);
    valores[field.key] = value.success ? (value.data as Record<string, unknown>) : {};
  }
  return {
    formato: FORMAT_ID,
    ficha_id: sheet.id,
    personaje: sheet.character.name,
    instrucciones: instructions,
    molde,
    valores,
    nuevos: [],
    notas: [],
  };
}

/** El texto del archivo (lo mismo se descarga y se copia). */
export function sheetFileText(sheet: SheetView, instructions: string): string {
  return JSON.stringify(buildSheetFile(sheet, instructions), null, 2);
}
