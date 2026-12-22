"use server";

import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { es } from "@/i18n/es";
import { pageHref } from "@/lib/page-path";
import type { FillPreview } from "@/lib/templates/fill";
import { TEMPLATE_KINDS } from "@/lib/templates/kinds";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";
import { createSupabaseServerClient } from "@/server/supabase";
import type { FormState } from "@/server/actions/worlds";

// Plantillas de página (TPL-01..04). Todo lo hacen funciones de la base que comprueban que quien llama es el GM del mundo;
// aquí se validan los datos, se rechaza en «Ver como…» y se refresca la pantalla.

const id = z.uuid();
const name = z.string().trim().min(1).max(80);
const kind = z.enum(TEMPLATE_KINDS);
const slug = z.string().min(1).max(200);
const errors = es.pageTemplates.errors;

function fail(code: string | undefined): FormState {
  if (code === "42501") return { error: errors.notAllowed };
  if (code === "22023" || code === "23514") return { error: errors.invalid };
  if (code === "23505") return { error: errors.duplicate };
  if (code === "54000") return { error: errors.limit };
  return { error: errors.generic };
}

/** El mundo, si quien llama es su GM y no está en «Ver como…». Todo lo demás recibe la misma respuesta. */
async function gmWorld(worldSlug: string): Promise<{ id: string } | null> {
  const world = await getWorldContext(worldSlug);
  if (!world || world.myRole !== "gm" || (await getViewAs(world))) return null;
  return { id: world.id };
}

const saveAsInput = z.object({ worldSlug: slug, pageId: id, name, kind });

/** «Guardar como plantilla»: una nueva. Un nombre repetido es un error, nunca un reemplazo. */
export async function saveAsTemplate(raw: z.input<typeof saveAsInput>): Promise<FormState> {
  const parsed = saveAsInput.safeParse(raw);
  if (!parsed.success) return fail("22023");
  if (!(await gmWorld(parsed.data.worldSlug))) return fail("42501");
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("save_page_as_new_template", {
    p_page_id: parsed.data.pageId,
    p_name: parsed.data.name,
    p_kind: parsed.data.kind,
  });
  if (error) return fail(error.code);
  refresh();
  return { error: null };
}

const previewInput = z.object({ worldSlug: slug, pageId: id, templateId: id });

/** «¿Dónde lo aplico?»: qué datos les faltarían a las páginas de la plantilla si se guarda esta página sobre ella. */
export async function previewTemplateFill(
  raw: z.input<typeof previewInput>,
): Promise<{ error: string | null; pages: FillPreview[] }> {
  const failed = (code: string | undefined) => ({ error: fail(code).error, pages: [] });
  const parsed = previewInput.safeParse(raw);
  if (!parsed.success) return failed("22023");
  if (!(await gmWorld(parsed.data.worldSlug))) return failed("42501");
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("preview_template_missing", {
    p_template_id: parsed.data.templateId,
    p_source_page_id: parsed.data.pageId,
  });
  if (error) return failed(error.code);
  const pages = z
    .array(z.object({ id: z.string(), title: z.string(), missing: z.array(z.string()) }))
    .safeParse(data);
  return pages.success ? { error: null, pages: pages.data } : failed(undefined);
}

/** `fillPageIds`: las páginas que ya existen a las que además se les agrega lo que falta (nada, si está vacío). */
const overInput = previewInput.extend({ fillPageIds: z.array(id).max(1000).default([]) });

/** Guardar una página sobre una plantilla que ya existe. Conserva su nombre, tipo, colección y expansión. */
export async function saveOverTemplate(raw: z.input<typeof overInput>): Promise<FormState> {
  const parsed = overInput.safeParse(raw);
  if (!parsed.success) return fail("22023");
  if (!(await gmWorld(parsed.data.worldSlug))) return fail("42501");
  const supabase = await createSupabaseServerClient();
  const { pageId, templateId, fillPageIds } = parsed.data;
  const target = { p_page_id: pageId, p_template_id: templateId };
  const { error } =
    fillPageIds.length > 0
      ? await supabase.rpc("save_page_over_template_filling", {
          ...target,
          p_page_ids: fillPageIds,
        })
      : await supabase.rpc("save_page_over_template", target);
  if (error) return fail(error.code);
  refresh();
  return { error: null };
}

const backToSettings = (worldSlug: string): never => {
  revalidatePath(`/w/${worldSlug}`, "layout");
  redirect(`/w/${worldSlug}/ajustes?s=plantillas`);
};

/** Guardar el borrador de una plantilla: el borrador se borra y se vuelve a Ajustes. */
export async function saveTemplateDraft(raw: z.input<typeof overInput>): Promise<FormState> {
  const result = await saveOverTemplate(raw);
  return result.error ? result : backToSettings(raw.worldSlug);
}

const pageInput = z.object({ worldSlug: slug, pageId: id });

/** Descartar el borrador: la plantilla queda como estaba. */
export async function discardTemplateDraft(raw: z.input<typeof pageInput>): Promise<FormState> {
  const parsed = pageInput.safeParse(raw);
  if (!parsed.success) return fail("22023");
  if (!(await gmWorld(parsed.data.worldSlug))) return fail("42501");
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("discard_template_draft", {
    p_page_id: parsed.data.pageId,
  });
  return error ? fail(error.code) : backToSettings(parsed.data.worldSlug);
}

const templateInput = z.object({ worldSlug: slug, templateId: id });

/** Editar una plantilla: abre su borrador (el que quedó empezado, si hay) en el editor de páginas. */
export async function editTemplate(raw: z.input<typeof templateInput>): Promise<FormState> {
  const parsed = templateInput.safeParse(raw);
  if (!parsed.success) return fail("22023");
  const { worldSlug, templateId } = parsed.data;
  if (!(await gmWorld(worldSlug))) return fail("42501");
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("open_template_draft", {
    p_template_id: templateId,
  });
  if (error || !data) return fail(error?.code);
  redirect(pageHref(worldSlug, data));
}

const createInput = z.object({ worldSlug: slug, name, kind });

/** Una plantilla en blanco, que se abre para editar. */
export async function createTemplate(raw: z.input<typeof createInput>): Promise<FormState> {
  const parsed = createInput.safeParse(raw);
  if (!parsed.success) return fail("22023");
  const world = await gmWorld(parsed.data.worldSlug);
  if (!world) return fail("42501");
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("create_page_template", {
    p_world_id: world.id,
    p_name: parsed.data.name,
    p_kind: parsed.data.kind,
  });
  if (error || !data) return fail(error?.code);
  revalidatePath(`/w/${parsed.data.worldSlug}`, "layout");
  return editTemplate({ worldSlug: parsed.data.worldSlug, templateId: data });
}

export async function duplicateTemplate(raw: z.input<typeof templateInput>): Promise<FormState> {
  const parsed = templateInput.safeParse(raw);
  if (!parsed.success) return fail("22023");
  if (!(await gmWorld(parsed.data.worldSlug))) return fail("42501");
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("duplicate_page_template", {
    p_template_id: parsed.data.templateId,
  });
  if (error) return fail(error.code);
  refresh();
  return { error: null };
}

const detailsInput = templateInput.extend({
  name,
  kind,
  description: z.string().trim().max(300),
  isDefault: z.boolean(),
});

/** Nombre, tipo, descripción y si es la habitual de su tipo. */
export async function updateTemplate(raw: z.input<typeof detailsInput>): Promise<FormState> {
  const parsed = detailsInput.safeParse(raw);
  if (!parsed.success) return fail("22023");
  const { worldSlug, templateId, isDefault, ...change } = parsed.data;
  const world = await gmWorld(worldSlug);
  if (!world) return fail("42501");
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("templates")
    .update(change)
    .eq("id", templateId)
    .eq("world_id", world.id)
    .select("is_default")
    .maybeSingle();
  if (error || !data) return fail(error?.code ?? "42501");
  if (change.kind !== "other" && data.is_default !== isDefault) {
    const { error: defaultError } = await supabase.rpc("set_default_page_template", {
      p_template_id: templateId,
      p_on: isDefault,
    });
    if (defaultError) return fail(defaultError.code);
  }
  refresh();
  return { error: null };
}

/** Borrar una plantilla no toca las páginas creadas con ella (son independientes, TPL-03). */
export async function deleteTemplate(raw: z.input<typeof templateInput>): Promise<FormState> {
  const parsed = templateInput.safeParse(raw);
  if (!parsed.success) return fail("22023");
  const world = await gmWorld(parsed.data.worldSlug);
  if (!world) return fail("42501");
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("templates")
    .delete()
    .eq("id", parsed.data.templateId)
    .eq("world_id", world.id);
  if (error) return fail(error.code);
  refresh();
  return { error: null };
}

const undoInput = z.object({ worldSlug: slug, batchId: id });

/** Deshacer el último agregado de una plantilla. Lo que ya se completó o se reveló se queda (`kept`). */
export async function undoTemplateFill(
  raw: z.input<typeof undoInput>,
): Promise<{ error: string | null; kept: number }> {
  const failed = (code: string | undefined) => ({ error: fail(code).error, kept: 0 });
  const parsed = undoInput.safeParse(raw);
  if (!parsed.success) return failed("22023");
  if (!(await gmWorld(parsed.data.worldSlug))) return failed("42501");
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("undo_template_missing", {
    p_batch_id: parsed.data.batchId,
  });
  if (error) return failed(error.code);
  refresh();
  return { error: null, kept: z.object({ kept: z.number() }).catch({ kept: 0 }).parse(data).kept };
}

/** Plantilla de las entradas nuevas de una colección (null = en blanco). */
export async function setDefaultTemplate(
  collectionId: string,
  templateId: string | null,
): Promise<FormState> {
  if (templateId !== null && !id.safeParse(templateId).success) return fail("22023");
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("collections")
    .update({ default_template_id: templateId })
    .eq("id", collectionId);
  if (error) return fail(error.code);
  refresh();
  return { error: null };
}
