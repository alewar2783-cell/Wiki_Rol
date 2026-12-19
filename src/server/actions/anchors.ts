"use server";

import { generateKeyBetween, generateNKeysBetween } from "fractional-indexing";
import { idInput, visibilityInput, type VisibilityInput } from "@/lib/boards/types";
import {
  done,
  fail,
  gmWorld,
  invalid,
  notFound,
  settle,
  type BoardsResult,
} from "@/server/boards-write";
import { createSupabaseServerClient } from "@/server/supabase";

// «Ancladas acá»: reordenar, revelar y quitar (solo el GM; la base lo vuelve a vigilar).
// Para ANCLAR se usa `place` (actions/boards.ts). Quitar un ancla nunca borra la tarjeta.

export async function removeAnchor(worldSlug: string, anchorId: string): Promise<BoardsResult> {
  if (!idInput.safeParse(anchorId).success) return invalid();
  const gm = await gmWorld(worldSlug);
  if ("error" in gm) return gm.error;
  const supabase = await createSupabaseServerClient();
  return settle(
    await supabase
      .from("anchors")
      .delete()
      .eq("id", anchorId)
      .eq("world_id", gm.world.id)
      .select("id"),
  );
}

export async function setAnchorVisibility(
  worldSlug: string,
  anchorId: string,
  input: VisibilityInput,
): Promise<BoardsResult> {
  const parsed = visibilityInput.safeParse(input);
  if (!idInput.safeParse(anchorId).success || !parsed.success) return invalid();
  const gm = await gmWorld(worldSlug);
  if ("error" in gm) return gm.error;
  const supabase = await createSupabaseServerClient();
  return settle(
    await supabase
      .from("anchors")
      .update({ visibility: parsed.data.visibility, visible_to: parsed.data.visibleTo })
      .eq("id", anchorId)
      .eq("world_id", gm.world.id)
      .select("id"),
  );
}

/** Mueve un ancla delante de `beforeId` (null: al final) dentro de su página. */
export async function moveAnchor(
  worldSlug: string,
  anchorId: string,
  beforeId: string | null,
): Promise<BoardsResult> {
  if (!idInput.safeParse(anchorId).success) return invalid();
  if (beforeId !== null && !idInput.safeParse(beforeId).success) return invalid();
  if (beforeId === anchorId) return invalid();
  const gm = await gmWorld(worldSlug);
  if ("error" in gm) return gm.error;
  const supabase = await createSupabaseServerClient();

  const moved = await supabase
    .from("anchors")
    .select("container_page_id")
    .eq("id", anchorId)
    .eq("world_id", gm.world.id)
    .maybeSingle();
  if (moved.error) return fail(moved.error.code);
  if (!moved.data) return notFound();

  const list = await supabase
    .from("anchors")
    .select("id, position")
    .eq("container_page_id", moved.data.container_page_id)
    .order("position")
    .order("created_at")
    .order("id");
  if (list.error) return fail(list.error.code);
  const others = (list.data ?? []).filter((a) => a.id !== anchorId);
  const at = beforeId === null ? others.length : others.findIndex((a) => a.id === beforeId);
  if (at < 0) return notFound();

  const prev = others[at - 1]?.position ?? null;
  const next = others[at]?.position ?? null;
  const update = (id: string, position: string) =>
    supabase.from("anchors").update({ position }).eq("id", id).select("id");

  if (prev === null || next === null || prev < next) {
    return settle(await update(anchorId, generateKeyBetween(prev, next)));
  }

  // Dos anclas quedaron con la misma posición (altas simultáneas): se renumeran todas.
  const ids = others.map((a) => a.id);
  ids.splice(at, 0, anchorId);
  const keys = generateNKeysBetween(null, null, ids.length);
  for (const [i, id] of ids.entries()) {
    const result = await update(id, keys[i] as string);
    if (result.error) return fail(result.error.code);
  }
  return done();
}
