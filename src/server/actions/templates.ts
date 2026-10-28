"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { es } from "@/i18n/es";
import { createSupabaseServerClient } from "@/server/supabase";
import type { FormState } from "@/server/actions/worlds";

// Plantillas (TPL-01..04). Copiar e instanciar lo hacen funciones de la base que comprueban que
// quien llama es el GM del mundo; aquí solo se validan los datos y se refresca la página.

const id = z.uuid();
const name = z.string().trim().min(1).max(80);

function fail(code: string | undefined): FormState {
  if (code === "42501") return { error: es.worlds.errors.onlyGm };
  if (code === "22023" || code === "23514") return { error: es.templates.errors.invalid };
  if (code === "23505") return { error: es.templates.errors.duplicate };
  return { error: es.worlds.errors.generic };
}

/** "Guardar como plantilla": copia la página (si ya hay una con ese nombre, la reemplaza). */
export async function saveAsTemplate(pageId: string, rawName: string): Promise<FormState> {
  const parsed = name.safeParse(rawName);
  if (!id.safeParse(pageId).success || !parsed.success) return fail("22023");
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("save_page_as_template", {
    p_page_id: pageId,
    p_name: parsed.data,
  });
  if (error) return fail(error.code);
  refresh();
  return { error: null };
}

export async function renameTemplate(templateId: string, rawName: string): Promise<FormState> {
  const parsed = name.safeParse(rawName);
  if (!parsed.success) return fail("22023");
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("templates")
    .update({ name: parsed.data })
    .eq("id", templateId);
  if (error) return fail(error.code);
  refresh();
  return { error: null };
}

/** Borrar una plantilla no toca las páginas creadas con ella (son independientes, TPL-03). */
export async function deleteTemplate(templateId: string): Promise<FormState> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("templates").delete().eq("id", templateId);
  if (error) return fail(error.code);
  refresh();
  return { error: null };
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
