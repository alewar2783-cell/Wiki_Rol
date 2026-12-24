"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { es } from "@/i18n/es";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";
import { endPosition, endPositions } from "@/server/page-position";
import { createSupabaseServerClient } from "@/server/supabase";

export type SectionOutcome = { ok: true } | { ok: false; error: string };

const input = z.object({ worldSlug: z.string().min(1).max(100), pageId: z.uuid() });

/** El GM que edita (no en «Ver como…») y su mundo. */
async function editor(worldSlug: string) {
  const world = await getWorldContext(worldSlug);
  if (!world || world.myRole !== "gm" || (await getViewAs(world))) return null;
  return world;
}

/** Una sección nueva, al final. Nace oculta, como toda página. */
export async function createSection(worldSlug: string, title: string): Promise<SectionOutcome> {
  const name = z.string().trim().min(1).max(200).safeParse(title);
  if (!name.success) return { ok: false, error: es.worlds.errors.missingName };
  const world = await editor(worldSlug);
  if (!world) return { ok: false, error: es.worlds.errors.onlyGm };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("pages").insert({
    world_id: world.id,
    title: name.data,
    kind: "folder",
    position: await endPosition(supabase, world.id, null),
  });
  if (error) return { ok: false, error: es.worlds.errors.generic };
  revalidatePath(`/w/${worldSlug}`, "layout");
  return { ok: true };
}

/**
 * Borra una sección (va a la papelera) y deja sus páginas sueltas, arriba de todo. No cambia quién ve cada una: una página
 * no hereda la visibilidad de su carpeta (PERMISSIONS §3.5).
 */
export async function deleteSection(raw: z.input<typeof input>): Promise<SectionOutcome> {
  const parsed = input.safeParse(raw);
  const fail = { ok: false as const, error: es.wikiHome.errors.remove };
  if (!parsed.success) return fail;
  const { worldSlug, pageId } = parsed.data;
  const world = await editor(worldSlug);
  if (!world) return { ok: false, error: es.worlds.errors.onlyGm };
  const supabase = await createSupabaseServerClient();
  const { data: tree, error: treeError } = await supabase.rpc("get_world_tree", {
    p_world_id: world.id,
  });
  const section = tree?.find(
    (row) => row.id === pageId && row.kind === "folder" && row.visible_parent_id === null,
  );
  if (treeError || !section) return fail;
  // Una colección no se separa de sus entradas: se borra desde su página
  if (section.own_collection_id) return { ok: false, error: es.wikiHome.errors.collection };

  // Un objeto o una habilidad no sale en el árbol: con uno adentro no se toca, iría a la papelera sin avisar
  const { data: inside, error: insideError } = await supabase.rpc("gm_child_pages", {
    p_page_id: pageId,
  });
  if (insideError || inside.some((one) => one.kind === "item" || one.kind === "ability"))
    return fail;
  const children = tree.filter((row) => row.visible_parent_id === pageId);
  const keys = await endPositions(supabase, world.id, null, children.length);
  for (const [index, child] of children.entries()) {
    const { error } = await supabase
      .from("pages")
      .update({ parent_id: null, position: keys[index] as string })
      .eq("id", child.id);
    // Lo que ya salió queda suelto y el resto sigue en su sección: no se pierde nada
    if (error) return fail;
  }
  const { error } = await supabase.rpc("trash_page", { p_page_id: pageId });
  if (error) return fail;
  revalidatePath(`/w/${worldSlug}`, "layout");
  return { ok: true };
}
