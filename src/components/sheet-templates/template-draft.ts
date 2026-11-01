import { uniqueKey } from "@/lib/sheet/sheet";
import {
  type SheetDefinition,
  sheetDefinitionSchema,
  type SheetFieldDefinition,
  type SheetFieldKind,
} from "@/lib/sheets/definition";

// El borrador de un molde mientras el GM lo edita. Cada cambio devuelve un borrador nuevo.

export type TemplateIssue = { path: string; message: string };

/** Los problemas del borrador; `path` dice dónde (modules.1.fields.0.key). */
export function issuesOf(draft: SheetDefinition): TemplateIssue[] {
  const parsed = sheetDefinitionSchema.safeParse(draft);
  if (parsed.success) return [];
  return parsed.error.issues.map((issue) => ({
    path: issue.path.join("."),
    message: issue.message,
  }));
}

function moved<T>(list: readonly T[], from: number, to: number): T[] {
  const copy = [...list];
  const [item] = copy.splice(from, 1);
  if (item !== undefined) copy.splice(Math.min(to, copy.length), 0, item);
  return copy;
}

export function moveModule(draft: SheetDefinition, from: number, to: number): SheetDefinition {
  return { ...draft, modules: moved(draft.modules, from, to) };
}

export type FieldPlace = { module: number; field: number };

/** Mueve un campo, dentro de su módulo o a otro. */
export function moveField(
  draft: SheetDefinition,
  from: FieldPlace,
  to: FieldPlace,
): SheetDefinition {
  const item = draft.modules[from.module]?.fields[from.field];
  if (!item || !draft.modules[to.module]) return draft;
  if (from.module === to.module) {
    return updateModule(draft, from.module, (fields) => moved(fields, from.field, to.field));
  }
  const without = updateModule(draft, from.module, (fields) =>
    fields.filter((_, index) => index !== from.field),
  );
  return updateModule(without, to.module, (fields) => [
    ...fields.slice(0, to.field),
    item,
    ...fields.slice(to.field),
  ]);
}

function updateModule(
  draft: SheetDefinition,
  moduleIndex: number,
  change: (fields: SheetFieldDefinition[]) => SheetFieldDefinition[],
): SheetDefinition {
  return {
    ...draft,
    modules: draft.modules.map((module, index) =>
      index === moduleIndex ? { ...module, fields: change(module.fields) } : module,
    ),
  };
}

/** Agrega un campo al final del módulo; la clave sale del nombre, y es única en todo el molde. */
export function addField(
  draft: SheetDefinition,
  moduleIndex: number,
  label: string,
  kind: SheetFieldKind,
): SheetDefinition {
  const taken = draft.modules.flatMap((module) => module.fields.map((field) => field.key));
  const field: SheetFieldDefinition = {
    key: uniqueKey(label, taken),
    label,
    kind,
    ...(kind === "resource" ? { config: { display: "bar" as const } } : {}),
  };
  return updateModule(draft, moduleIndex, (fields) => [...fields, field]);
}

export function removeField(
  draft: SheetDefinition,
  moduleIndex: number,
  fieldIndex: number,
): SheetDefinition {
  return updateModule(draft, moduleIndex, (fields) =>
    fields.filter((_, index) => index !== fieldIndex),
  );
}
