"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { es } from "@/i18n/es";
import type { Json } from "@/lib/database.types";
import { sheetDefinitionSchema } from "@/lib/sheets/definition";
import { getWorldContext } from "@/server/queries/worlds";
import { createSupabaseServerClient } from "@/server/supabase";

// Moldes de ficha (solo el GM; quién puede qué lo decide la base de datos). Guardar un molde no
// cambia ninguna ficha: se aplica aparte, después de mirar la vista previa.

export type TemplateOutcome = { ok: true } | { ok: false; error: string };

const failure = (error: string): TemplateOutcome => ({ ok: false, error });

const databaseFailure = (error: { code?: string; message?: string }): TemplateOutcome => {
  if (error.code === "42501") return failure(es.sheets.errors.onlyGm);
  if (error.message === "kind_conflict") return failure(es.sheets.errors.kindConflict);
  if (error.code === "22023") return failure(es.sheets.errors.invalidTemplate);
  return failure(es.sheets.errors.generic);
};

const worldSlugSchema = z.string().min(1).max(100);
const nameSchema = z.string().trim().min(1).max(120);

async function gmWorld(worldSlug: string) {
  const world = await getWorldContext(worldSlug);
  return world?.myRole === "gm" ? world : null;
}

const createInput = z.object({
  worldSlug: worldSlugSchema,
  name: nameSchema,
  fromTemplate: z.uuid().optional(),
  /** Un molde de mini-ficha parte siempre de otro de mini-ficha. */
  kind: z.enum(["character", "mini"]).optional(),
});

export async function createSheetTemplate(
  raw: z.input<typeof createInput>,
): Promise<TemplateOutcome> {
  const parsed = createInput.safeParse(raw);
  if (!parsed.success) return failure(es.sheets.errors.invalidTemplate);
  const world = await gmWorld(parsed.data.worldSlug);
  if (!world) return failure(es.sheets.errors.onlyGm);
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("create_sheet_template", {
    p_world_id: world.id,
    p_name: parsed.data.name,
    ...(parsed.data.fromTemplate ? { p_from_template: parsed.data.fromTemplate } : {}),
    ...(parsed.data.kind ? { p_kind: parsed.data.kind } : {}),
  });
  if (error) return databaseFailure(error);
  refresh();
  return { ok: true };
}

const saveInput = z.object({
  worldSlug: worldSlugSchema,
  templateId: z.uuid(),
  name: nameSchema,
  definition: sheetDefinitionSchema,
});

/** La versión en la que quedó: si es la misma que antes, no cambió nada. */
export type SaveTemplateOutcome = { ok: true; version: number } | { ok: false; error: string };

export async function saveSheetTemplate(
  raw: z.input<typeof saveInput>,
): Promise<SaveTemplateOutcome> {
  const parsed = saveInput.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? es.sheets.errors.invalidTemplate,
    };
  }
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("save_sheet_template", {
    p_template_id: parsed.data.templateId,
    p_name: parsed.data.name,
    p_definition: parsed.data.definition as unknown as Json,
  });
  if (error) return databaseFailure(error) as { ok: false; error: string };
  refresh();
  return { ok: true, version: data };
}

const templateInput = z.object({ worldSlug: worldSlugSchema, templateId: z.uuid() });

export async function deleteSheetTemplate(
  raw: z.input<typeof templateInput>,
): Promise<TemplateOutcome> {
  const parsed = templateInput.safeParse(raw);
  if (!parsed.success) return failure(es.sheets.errors.invalidTemplate);
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("delete_sheet_template", {
    p_template_id: parsed.data.templateId,
  });
  if (error) return databaseFailure(error);
  refresh();
  return { ok: true };
}

export async function setDefaultSheetTemplate(
  raw: z.input<typeof templateInput>,
): Promise<TemplateOutcome> {
  const parsed = templateInput.safeParse(raw);
  if (!parsed.success) return failure(es.sheets.errors.invalidTemplate);
  const world = await gmWorld(parsed.data.worldSlug);
  if (!world) return failure(es.sheets.errors.onlyGm);
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("set_default_sheet_template", {
    p_world_id: world.id,
    p_template_id: parsed.data.templateId,
  });
  if (error) return databaseFailure(error);
  refresh();
  return { ok: true };
}

const applyInput = templateInput.extend({ sheetIds: z.array(z.uuid()).min(1).max(500) });

export type TemplateApplyPreview = {
  sheetId: string;
  added: string[];
  updated: string[];
  archived: string[];
  restored: string[];
  conflicts: string[];
};

/** Qué le pasaría a cada ficha si se aplicara el molde (sin cambiar nada). */
export async function previewTemplateApply(
  raw: z.input<typeof applyInput>,
): Promise<{ ok: true; preview: TemplateApplyPreview[] } | { ok: false; error: string }> {
  const parsed = applyInput.safeParse(raw);
  if (!parsed.success)
    return failure(es.sheets.errors.invalidTemplate) as { ok: false; error: string };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("preview_sheet_template_apply", {
    p_template_id: parsed.data.templateId,
    p_sheet_ids: parsed.data.sheetIds,
  });
  if (error) return databaseFailure(error) as { ok: false; error: string };

  // La base responde con claves; al GM le mostramos los nombres
  const [{ data: template }, { data: fields }] = await Promise.all([
    supabase
      .from("sheet_templates")
      .select("definition")
      .eq("id", parsed.data.templateId)
      .maybeSingle(),
    supabase
      .from("sheet_fields")
      .select("sheet_id, key, label")
      .in("sheet_id", parsed.data.sheetIds),
  ]);
  const definition = sheetDefinitionSchema.safeParse(template?.definition);
  const newLabels = new Map(
    (definition.success ? definition.data.modules : [])
      .flatMap((module) => module.fields)
      .map((field) => [field.key, field.label]),
  );
  const sheetLabels = new Map(
    (fields ?? []).map((field) => [`${field.sheet_id}:${field.key}`, field.label]),
  );
  return {
    ok: true,
    preview: (data ?? []).map((row) => {
      const labels = (keys: string[]) =>
        keys.map((key) => newLabels.get(key) ?? sheetLabels.get(`${row.sheet_id}:${key}`) ?? key);
      return {
        sheetId: row.sheet_id,
        added: labels(row.added),
        updated: labels(row.updated),
        archived: labels(row.archived),
        restored: labels(row.restored),
        conflicts: labels(row.conflicts),
      };
    }),
  };
}

export async function applyTemplate(raw: z.input<typeof applyInput>): Promise<TemplateOutcome> {
  const parsed = applyInput.safeParse(raw);
  if (!parsed.success) return failure(es.sheets.errors.invalidTemplate);
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("apply_sheet_template", {
    p_template_id: parsed.data.templateId,
    p_sheet_ids: parsed.data.sheetIds,
  });
  if (error) return databaseFailure(error);
  refresh();
  return { ok: true };
}
