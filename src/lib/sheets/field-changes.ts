import { z } from "zod";
import { fieldChangesText } from "@/i18n/field-changes";
import { canArrange } from "./arrangement";
import { sheetFieldKinds } from "./definition";
import type { SheetField, SheetModule } from "./variables";

// Reacomodar los campos de la ficha (A6). Mover un campo propio lo cambia de lugar de verdad, para todos, y no solo
// en el acomodo de la vista: por eso puede ir a cualquier parte. La base anota cada cambio y sabe deshacerlo.

export const fieldChangeSchema = z.object({
  id: z.uuid(),
  fieldId: z.uuid(),
  label: z.string(),
  action: z.enum(["move", "convert", "note"]),
  at: z.string(),
  who: z.string().nullable(),
  hidden: z.boolean(),
  fromModule: z.string().nullable(),
  toModule: z.string().nullable(),
  fromKind: z.enum(sheetFieldKinds),
  toKind: z.enum(sheetFieldKinds),
  was: z.string(),
});
export type FieldChange = z.infer<typeof fieldChangeSchema>;
export const fieldChangesSchema = z.array(fieldChangeSchema);

/** Qué se le hizo al campo, en una frase. */
export function fieldChangeText(change: FieldChange): string {
  const t = fieldChangesText.list;
  if (change.action === "note") return t.note(change.label);
  if (change.action === "convert") return t.convert(change.label, change.fromKind, change.toKind);
  return t.move(change.label, change.fromModule ?? t.noModule, change.toModule ?? t.noModule);
}

/** Lo que agregó el jugador o el GM a esta ficha. Lo del molde, las monedas y los espacios no se cambian de lugar. */
export function isOwnField(field: Pick<SheetField, "origin" | "kind" | "config">): boolean {
  return (
    field.origin === "player" && field.kind !== "slot" && field.config.coin_value === undefined
  );
}

/** Un estado se prende y se apaga: no es algo para leer en Notas. */
export function canGoToNotes(field: Pick<SheetField, "origin" | "kind" | "config">): boolean {
  return isOwnField(field) && field.kind !== "status";
}

/**
 * Los módulos a los que puede ir un campo propio: donde después se ve. «Estados» muestra solo estados, y una barra en
 * Información se dibuja con los demás recursos.
 */
export function moveTargets(
  field: Pick<SheetField, "kind">,
  homeId: string,
  modules: readonly SheetModule[],
): SheetModule[] {
  return modules.filter(
    (module) =>
      module.id !== homeId &&
      canArrange(module) &&
      !(module.key === "estados" && field.kind !== "status") &&
      !(module.group === "trasfondo" && field.kind === "resource"),
  );
}
