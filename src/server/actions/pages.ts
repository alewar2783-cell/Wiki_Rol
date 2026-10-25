"use server";

import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { es } from "@/i18n/es";
import { createSupabaseServerClient } from "@/server/supabase";
import type { FormState } from "@/server/actions/worlds";

function text(formData: FormData, field: string): string {
  const value = formData.get(field);
  return typeof value === "string" ? value.trim() : "";
}

const VISIBILITIES = ["gm", "all", "custom"] as const;
type EditableVisibility = (typeof VISIBILITIES)[number];

function pageError(code: string | undefined): string {
  switch (code) {
    case "42501":
      return es.worlds.errors.onlyGm;
    case "23514":
      return es.pages.errors.invalid;
    default:
      return es.worlds.errors.generic;
  }
}

/** El GM crea una página o carpeta. Nace oculta (R-06). Lleva a la página nueva. */
export async function createPage(_previous: FormState, formData: FormData): Promise<FormState> {
  const worldId = text(formData, "worldId");
  const worldSlug = text(formData, "worldSlug");
  const title = text(formData, "title");
  const kind = text(formData, "kind") === "folder" ? "folder" : "page";
  const parentId = text(formData, "parentId") || null;
  if (!title) return { error: es.worlds.errors.missingName };

  const supabase = await createSupabaseServerClient();
  const id = crypto.randomUUID();
  const { error } = await supabase
    .from("pages")
    .insert({ id, world_id: worldId, title, kind, parent_id: parentId });
  if (error) return { error: pageError(error.code) };

  // El árbol vive en el layout del mundo: sin esto, la redirección reutiliza el árbol viejo
  revalidatePath(`/w/${worldSlug}`, "layout");
  redirect(`/w/${worldSlug}/p/${id}`);
}

/** El GM cambia el título de una página. */
export async function renamePage(_previous: FormState, formData: FormData): Promise<FormState> {
  const title = text(formData, "title");
  if (!title) return { error: es.worlds.errors.missingName };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("pages")
    .update({ title })
    .eq("id", text(formData, "pageId"));
  if (error) return { error: pageError(error.code) };

  refresh();
  return { error: null };
}

/**
 * El GM decide quién ve una página (PERMISSIONS §3): oculta, para todos, o revelada
 * a campañas / partidas / personajes / personajes en una partida.
 */
export async function setPageVisibility(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const raw = text(formData, "visibility");
  const visibility: EditableVisibility = (VISIBILITIES as readonly string[]).includes(raw)
    ? (raw as EditableVisibility)
    : "gm";
  const audiences = formData
    .getAll("audience")
    .filter((value): value is string => typeof value === "string" && value !== "");
  if (visibility === "custom" && audiences.length === 0) {
    return { error: es.pages.errors.noAudience };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("pages")
    .update({ visibility, visible_to: visibility === "custom" ? audiences : [] })
    .eq("id", text(formData, "pageId"));
  if (error) return { error: pageError(error.code) };

  refresh();
  return { error: null };
}

/** El GM manda una página a la papelera (se puede recuperar; ROLL-02). */
export async function trashPage(formData: FormData): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase
    .from("pages")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", text(formData, "pageId"));
  const worldSlug = text(formData, "worldSlug");
  revalidatePath(`/w/${worldSlug}`, "layout");
  redirect(`/w/${worldSlug}`);
}
