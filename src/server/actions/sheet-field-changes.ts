"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { es } from "@/i18n/es";
import { fieldChangesText } from "@/i18n/field-changes";
import { convertibleKinds } from "@/lib/sheets/arrangement";
import type { FieldChange } from "@/lib/sheets/field-changes";
import { getFieldChanges } from "@/server/queries/sheet-field-changes";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";
import { createSupabaseServerClient } from "@/server/supabase";

// Reacomodar los campos de la ficha (A6): mover, cambiar el tipo, pasar a Notas y deshacer. Quién puede y sobre qué
// lo decide la base, que responde lo mismo por un campo oculto que por uno que no existe.

type Failed = { ok: false; error: string };
/** `lossy`: el valor no entra en el tipo nuevo y todavía no se cambió nada. */
export type FieldChangeOutcome = { ok: true; changeId: string } | (Failed & { lossy?: true });
export type UndoOutcome = { ok: true; result: "done" | "kept" | "changed" } | Failed;

const t = fieldChangesText.errors;
const fail = (error: string): Failed => ({ ok: false, error });
const slug = z.string().min(1).max(100);
const fieldInput = z.object({ worldSlug: slug, fieldId: z.uuid() });

/** El cliente de quien puede escribir; en «Ver como…» no se cambia nada. */
async function writer(worldSlug: string) {
  const world = await getWorldContext(worldSlug);
  if (!world) return fail(es.sheets.errors.notYours);
  if (await getViewAs(world)) return fail(es.dice.errors.viewAs);
  return { ok: true as const, supabase: await createSupabaseServerClient() };
}

function failure(code: string | undefined): Failed & { lossy?: true } {
  if (code === "42501") return fail(es.sheets.errors.notYours);
  if (code === "55006") return fail(t.inUse);
  if (code === "22000") return { ...fail(es.sheets.arrange.lossy), lossy: true };
  if (code === "22023") return fail(es.sheets.errors.invalid);
  return fail(t.failed);
}

function settle(result: {
  data: string | null;
  error: { code?: string } | null;
}): FieldChangeOutcome {
  if (result.error || !result.data) return failure(result.error?.code);
  refresh();
  return { ok: true, changeId: result.data };
}

const moveInput = fieldInput.extend({ moduleId: z.uuid() });

/** Manda un campo propio a otro módulo. */
export async function moveSheetField(raw: z.input<typeof moveInput>): Promise<FieldChangeOutcome> {
  const parsed = moveInput.safeParse(raw);
  if (!parsed.success) return fail(es.sheets.errors.invalid);
  const access = await writer(parsed.data.worldSlug);
  if (!access.ok) return access;
  return settle(
    await access.supabase.rpc("move_sheet_field", {
      p_field_id: parsed.data.fieldId,
      p_module_id: parsed.data.moduleId,
    }),
  );
}

const convertInput = fieldInput.extend({
  kind: z.enum(convertibleKinds),
  /** Cambiarlo aunque el valor no entre: el original queda guardado para deshacer. */
  force: z.boolean().default(false),
});

/** Cambia el tipo de un campo. Si el valor no entra, avisa sin cambiar nada (`lossy`). */
export async function convertSheetField(
  raw: z.input<typeof convertInput>,
): Promise<FieldChangeOutcome> {
  const parsed = convertInput.safeParse(raw);
  if (!parsed.success) return fail(es.sheets.errors.invalid);
  const access = await writer(parsed.data.worldSlug);
  if (!access.ok) return access;
  return settle(
    await access.supabase.rpc("convert_sheet_field", {
      p_field_id: parsed.data.fieldId,
      p_kind: parsed.data.kind,
      p_force: parsed.data.force,
    }),
  );
}

/** Escribe un campo propio al final de Notas y lo saca de la ficha. */
export async function sheetFieldToNotes(
  raw: z.input<typeof fieldInput>,
): Promise<FieldChangeOutcome> {
  const parsed = fieldInput.safeParse(raw);
  if (!parsed.success) return fail(es.sheets.errors.invalid);
  const access = await writer(parsed.data.worldSlug);
  if (!access.ok) return access;
  return settle(
    await access.supabase.rpc("sheet_field_to_notes", { p_field_id: parsed.data.fieldId }),
  );
}

const undoInput = z.object({ worldSlug: slug, changeId: z.uuid(), confirm: z.boolean() });

/** Deshace el último cambio de un campo. «changed»: cambió después, y no se tocó nada hasta confirmar. */
export async function undoSheetFieldChange(raw: z.input<typeof undoInput>): Promise<UndoOutcome> {
  const parsed = undoInput.safeParse(raw);
  if (!parsed.success) return fail(es.sheets.errors.invalid);
  const access = await writer(parsed.data.worldSlug);
  if (!access.ok) return access;
  const { data, error } = await access.supabase.rpc("undo_sheet_field_change", {
    p_change_id: parsed.data.changeId,
    p_confirm: parsed.data.confirm,
  });
  if (error || (data !== "done" && data !== "kept" && data !== "changed")) {
    return failure(error?.code);
  }
  if (data !== "changed") refresh();
  return { ok: true, result: data };
}

const listInput = z.object({ sheetId: z.uuid() });

export async function loadFieldChanges(
  raw: z.input<typeof listInput>,
): Promise<{ ok: true; changes: FieldChange[] } | Failed> {
  const parsed = listInput.safeParse(raw);
  if (!parsed.success) return fail(t.list);
  try {
    return { ok: true, changes: await getFieldChanges(parsed.data.sheetId) };
  } catch {
    return fail(t.list);
  }
}
