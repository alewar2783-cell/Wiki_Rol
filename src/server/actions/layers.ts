"use server";

import { refresh, revalidatePath } from "next/cache";
import { es } from "@/i18n/es";
import { idInput, saveLayerInput, saveNoteInput } from "@/lib/layers/types";
import { createSupabaseServerClient } from "@/server/supabase";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";

// Capas del NPC (solo el GM) y notas de jugador. La base vuelve a comprobar todo (42501).

type Result = { ok: true } | { ok: false; error: string };
const t = es.layers.errors;
const fail = (error: string): Result => ({ ok: false, error });

function translate(code: string | undefined): Result {
  if (code === "42501") return fail(t.notAllowed);
  if (code === "54000") return fail(t.limit);
  if (code === "22023") return fail(t.invalid);
  return fail(t.generic);
}

function done(): Result {
  refresh();
  revalidatePath("/w/[worldSlug]", "layout");
  return { ok: true };
}

/** El mundo, si no está en «Ver como…» (con él, las escrituras se rechazan). */
async function writableWorld(slug: string) {
  if (typeof slug !== "string" || slug.length === 0 || slug.length > 200) return null;
  const world = await getWorldContext(slug);
  if (!world || (await getViewAs(world))) return null;
  return world;
}

export async function saveLayer(worldSlug: string, input: unknown): Promise<Result> {
  const parsed = saveLayerInput.safeParse(input);
  if (!parsed.success) return fail(t.invalid);
  const world = await writableWorld(worldSlug);
  if (!world || world.myRole !== "gm") return fail(t.notAllowed);
  const v = parsed.data;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("save_page_layer", {
    p_page_id: v.pageId,
    p_scope: v.scope,
    p_scope_id: v.scopeId,
    p_body: v.body,
    ...(v.visibility
      ? { p_visibility: v.visibility, p_visible_to: v.visibility === "custom" ? v.visibleTo : [] }
      : {}),
  });
  return error ? translate(error.code) : done();
}

export async function deleteLayer(worldSlug: string, layerId: string): Promise<Result> {
  if (!idInput.safeParse(layerId).success) return fail(t.invalid);
  const world = await writableWorld(worldSlug);
  if (!world || world.myRole !== "gm") return fail(t.notAllowed);
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("delete_page_layer", { p_layer_id: layerId });
  return error ? translate(error.code) : done();
}

export async function saveNote(worldSlug: string, input: unknown): Promise<Result> {
  const parsed = saveNoteInput.safeParse(input);
  if (!parsed.success) return fail(t.invalid);
  const world = await writableWorld(worldSlug);
  if (!world) return fail(t.notAllowed);
  const v = parsed.data;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("save_page_note", {
    p_page_id: v.pageId,
    p_body: v.body,
    p_shared_with: v.sharedWith,
    ...(v.noteId ? { p_note_id: v.noteId } : {}),
  });
  return error ? translate(error.code) : done();
}

export async function deleteNote(worldSlug: string, noteId: string): Promise<Result> {
  if (!idInput.safeParse(noteId).success) return fail(t.invalid);
  const world = await writableWorld(worldSlug);
  if (!world) return fail(t.notAllowed);
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("delete_page_note", { p_note_id: noteId });
  return error ? translate(error.code) : done();
}

/** El GM suma el texto de una nota a la capa de esa partida (nace oculta si no existía). */
export async function addNoteToLayer(worldSlug: string, noteId: string): Promise<Result> {
  if (!idInput.safeParse(noteId).success) return fail(t.invalid);
  const world = await writableWorld(worldSlug);
  if (!world || world.myRole !== "gm") return fail(t.notAllowed);
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("add_note_to_layer", { p_note_id: noteId });
  if (error?.code === "54000") return fail(t.layerFull);
  return error ? translate(error.code) : done();
}
