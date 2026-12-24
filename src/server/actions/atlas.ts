"use server";

import { generateKeyBetween } from "fractional-indexing";
import { refresh, revalidatePath } from "next/cache";
import { z } from "zod";
import { es } from "@/i18n/es";
import { conceal, reveal } from "@/lib/atlas/gm";
import { type AtlasPayload, atlasPayloadSchema } from "@/lib/atlas/import";
import { visibilityValueSchema } from "@/lib/visibility";
import { setMapVisibility } from "@/server/actions/maps";
import { getAtlasGmInfo } from "@/server/queries/atlas";
import { createSupabaseServerClient } from "@/server/supabase";

// Importar un atlas (solo el GM: lo comprueba la base). Las imágenes ya subieron directo a Storage y los mapas nuevos ya
// se crearon con `createMap`, ocultos; acá se guarda todo lo demás de una vez, o nada.

const stateSchema = z.object({
  maps: z.array(z.object({ key: z.string(), id: z.uuid(), hash: z.string() })),
  islands: z.array(z.object({ key: z.string(), asset: z.uuid(), hash: z.string().nullable() })),
});
export type AtlasImportState = z.infer<typeof stateSchema>;

const failure = (code?: string) => ({
  ok: false as const,
  error: code === "42501" ? es.maps.errors.onlyGm : es.maps.atlas.importFailed,
});

/** Qué hay importado, para no volver a subir lo que no cambió. */
export async function getAtlasImportState(
  worldId: string,
): Promise<{ ok: true; state: AtlasImportState } | { ok: false; error: string }> {
  if (!z.uuid().safeParse(worldId).success) return failure();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("atlas_import_state", { p_world_id: worldId });
  if (error) return failure(error.code);
  const parsed = stateSchema.safeParse(data);
  return parsed.success ? { ok: true, state: parsed.data } : failure();
}

export async function saveAtlas(
  worldId: string,
  payload: AtlasPayload,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const parsed = atlasPayloadSchema.safeParse(payload);
  if (!z.uuid().safeParse(worldId).success || !parsed.success) return failure();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("import_atlas", {
    p_world_id: worldId,
    p_data: parsed.data,
  });
  if (error) return failure(error.code);
  revalidatePath("/w/[worldSlug]/mapas", "page");
  revalidatePath("/w/[worldSlug]/mapas/[mapId]", "page");
  return { ok: true };
}

// --- Descubrir y enlazar (M2) -----------------------------------------------------------------------
// Solo el GM: lo comprueba la base en cada función. El aviso a los jugadores también sale de ahí.

type Outcome = { ok: boolean; error: string | null };
const id = z.uuid();
const DONE: Outcome = { ok: true, error: null };

function fail(code?: string): Outcome {
  if (code === "42501") return { ok: false, error: es.maps.errors.onlyGm };
  if (code === "23503") return { ok: false, error: es.maps.errors.badTarget };
  if (code === "23514") return { ok: false, error: es.maps.errors.invalid };
  return { ok: false, error: es.maps.errors.generic };
}
const invalid = (): Outcome => ({ ok: false, error: es.maps.errors.invalid });

/** ¿Quién ve este lugar, zona o isla? */
export async function setAtlasMarkAudience(markId: string, value: unknown): Promise<Outcome> {
  const parsed = visibilityValueSchema.safeParse(value);
  if (!parsed.success || !id.safeParse(markId).success) return invalid();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("set_atlas_mark_audience", {
    p_mark_id: markId,
    p_visibility: parsed.data.visibility,
    p_visible_to: parsed.data.visibility === "custom" ? parsed.data.visibleTo : [],
  });
  if (error) return fail(error.code);
  refresh();
  return DONE;
}

/** ¿Quién ve este mapa? Es la misma acción que en los ajustes del mapa; acá además avisa a quienes ahora lo ven. */
export async function setAtlasMapAudience(mapId: string, value: unknown): Promise<Outcome> {
  const result = await setMapVisibility("map", mapId, value);
  if (!result.ok) return { ok: false, error: result.error };
  // Si el aviso falla, el cambio ya está guardado: los jugadores lo ven al volver a la pantalla
  await (await createSupabaseServerClient()).rpc("announce_atlas_map", { p_map_id: mapId });
  return DONE;
}

/**
 * «Descubrir para esta partida»: el lugar o la zona, y los mapas de adentro, que sin eso seguirían ocultos. Al volver a
 * ocultar, primero los mapas: si algo falla a mitad de camino, nunca queda más a la vista de lo que estaba.
 */
export async function discoverAtlasMark(input: {
  worldId: string;
  markId: string;
  playthroughId: string;
  on: boolean;
}): Promise<Outcome> {
  const parsed = z
    .object({ worldId: id, markId: id, playthroughId: id, on: z.boolean() })
    .safeParse(input);
  if (!parsed.success) return invalid();
  const { worldId, markId, playthroughId, on } = parsed.data;
  // Se lee otra vez: otra pestaña pudo cambiar a quién se le mostró
  const info = await getAtlasGmInfo(worldId, playthroughId);
  const mark = info?.marks[markId];
  if (!info || !mark) return fail("42501");
  const change = on ? reveal : conceal;

  const setMark = () => setAtlasMarkAudience(markId, change(mark, playthroughId));
  const setMaps = async (): Promise<Outcome> => {
    for (const [mapId, map] of Object.entries(info.maps)) {
      if (map.mark !== markId) continue;
      const next = change(map, playthroughId);
      if (next.visibility === map.visibility && next.visibleTo.length === map.visibleTo.length)
        continue;
      const result = await setAtlasMapAudience(mapId, next);
      if (!result.ok) return result;
    }
    return DONE;
  };
  const first = await (on ? setMark() : setMaps());
  return first.ok ? (on ? setMaps() : setMark()) : first;
}

/** Mostrar a una partida el mapa entero, que nace oculto como todo lo demás. */
export async function showAtlasMap(input: {
  worldId: string;
  mapId: string;
  playthroughId: string;
}): Promise<Outcome> {
  const parsed = z.object({ worldId: id, mapId: id, playthroughId: id }).safeParse(input);
  if (!parsed.success) return invalid();
  const { worldId, mapId, playthroughId } = parsed.data;
  const map = (await getAtlasGmInfo(worldId, playthroughId))?.maps[mapId];
  return map ? setAtlasMapAudience(mapId, reveal(map, playthroughId)) : fail("42501");
}

/** Enlaza un lugar con su página, o lo suelta (`null`). */
export async function linkAtlasMark(markId: string, pageId: string | null): Promise<Outcome> {
  if (!id.safeParse(markId).success || !id.nullable().safeParse(pageId).success) return invalid();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("link_atlas_mark", {
    p_mark_id: markId,
    ...(pageId ? { p_page_id: pageId } : {}),
  });
  if (error) return fail(error.code);
  refresh();
  return DONE;
}

/** Crea la página de un lugar, con su nombre, y lo enlaza. Nace oculta y al final del árbol, como cualquier página. */
export async function createAtlasPage(input: {
  worldId: string;
  worldSlug: string;
  markId: string;
  title: string;
}): Promise<Outcome> {
  const parsed = z
    .object({
      worldId: id,
      worldSlug: z.string().min(1).max(100),
      markId: id,
      title: z.string().trim().min(1).max(120),
    })
    .safeParse(input);
  if (!parsed.success) return invalid();
  const { worldId, worldSlug, markId, title } = parsed.data;
  const supabase = await createSupabaseServerClient();
  const { data: taken } = await supabase.rpc("page_title_taken", {
    p_world_id: worldId,
    p_title: title,
  });
  if (taken) return { ok: false, error: es.maps.atlas.gm.pageTaken };
  const { data: last } = await supabase
    .from("pages")
    .select("position")
    .eq("world_id", worldId)
    .is("parent_id", null)
    .order("position", { ascending: false })
    .limit(1);
  const pageId = crypto.randomUUID();
  const { error } = await supabase.from("pages").insert({
    id: pageId,
    world_id: worldId,
    title,
    position: generateKeyBetween(last?.[0]?.position ?? null, null),
  });
  if (error) return fail(error.code);
  // La página nueva sale en el árbol, que vive en el layout del mundo
  revalidatePath(`/w/${worldSlug}`, "layout");
  return linkAtlasMark(markId, pageId);
}
