"use server";

import { refresh, revalidatePath } from "next/cache";
import { z } from "zod";
import { es } from "@/i18n/es";
import { fogMatchesMap, saveFogInput, type SaveFogInput } from "@/lib/fog/schema";
import { createMask, gridFor, packMask, unpackMask } from "@/lib/fog/mask";
import { getFogForViewer, type FogViewer } from "@/server/queries/map-fog";
import { getWorldContext } from "@/server/queries/worlds";
import { createSupabaseServerClient } from "@/server/supabase";

// F9b (niebla de guerra): activar, guardar y quitar la niebla de un mapa para una partida. Solo el GM
// escribe: cada acción valida la FORMA de la entrada, comprueba que quien llama es GM del mundo y solo
// entonces toca la base (que lo vuelve a vigilar con RLS y disparadores). Un UPDATE o DELETE que RLS deja
// en 0 filas no devuelve error, así que las escrituras piden `.select(...)` y 0 filas cuenta como fallo.

type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;
type Result = { ok: true } | { ok: false; error: string };

const errors = es.maps.fog.errors;
const failure = (error: string): Result => ({ ok: false, error });

/** Traduce el error de la base. */
function fail(code: string | undefined): Result {
  if (code === "42501") return failure(errors.notAllowed);
  if (code === "23503") return failure(errors.notFound);
  if (code === "23514") return failure(errors.invalid);
  return failure(errors.generic);
}

/** Termina bien: refresca la pantalla del mapa y la página donde esté el bloque «Mapa». */
function done(): Result {
  refresh();
  revalidatePath("/w/[worldSlug]/mapas/[mapId]", "page");
  revalidatePath("/w/[worldSlug]/p/[pageId]", "page");
  return { ok: true };
}

const id = z.uuid();
/** «Sin niebla ni nada que editar»: la forma estable cuando no se puede responder otra cosa. */
const noFog = (): FogViewer => ({ fog: null, editable: null, reason: null });
const targetInput = z.object({ worldId: id, mapId: id, playthroughId: id });

/** ¿Quien llama es GM de este mundo? (la base lo vuelve a vigilar con RLS: esto solo evita trabajo inútil). */
async function isGm(supabase: Supabase, worldId: string): Promise<boolean> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return false;
  const { data } = await supabase
    .from("world_members")
    .select("role")
    .eq("world_id", worldId)
    .eq("user_id", user.id)
    .eq("role", "gm")
    .maybeSingle();
  return data?.role === "gm";
}

/** Las medidas del mapa del mundo (bajo RLS); `null` si no existe, no se ve o no tiene medidas usables. */
async function readMapSize(
  supabase: Supabase,
  worldId: string,
  mapId: string,
): Promise<{ width: number; height: number } | null | "unusable"> {
  const { data } = await supabase
    .from("maps")
    .select("width, height")
    .eq("id", mapId)
    .eq("world_id", worldId)
    .maybeSingle();
  if (!data) return null;
  const { width, height } = data;
  return Number.isInteger(width) && width > 0 && Number.isInteger(height) && height > 0
    ? { width, height }
    : "unusable";
}

/**
 * Activa la niebla de un mapa para una partida: todo oculto (la máscara de ceros), con la grilla que
 * corresponde a las medidas del mapa. Si ya había niebla no se toca: sale bien sin pisarla.
 */
export async function enableFog(input: {
  worldId: string;
  mapId: string;
  playthroughId: string;
}): Promise<Result> {
  const parsed = targetInput.safeParse(input);
  if (!parsed.success) return failure(errors.invalid);
  const { worldId, mapId, playthroughId } = parsed.data;

  const supabase = await createSupabaseServerClient();
  if (!(await isGm(supabase, worldId))) return failure(errors.notAllowed);

  const size = await readMapSize(supabase, worldId, mapId);
  if (size === null) return failure(errors.notFound);
  if (size === "unusable") return failure(errors.invalid);

  const grid = gridFor(size.width, size.height);
  const { error } = await supabase.from("map_fog").insert({
    map_id: mapId,
    playthrough_id: playthroughId,
    world_id: worldId,
    cols: grid.cols,
    rows: grid.rows,
    cell: grid.cell,
    mask: packMask(createMask(grid, false)),
  });
  // 23505: ya había una fila para este mapa y esta partida; se deja como está
  if (error && error.code !== "23505") return fail(error.code);
  return done();
}

/**
 * Guarda la máscara completa de la niebla (la que dibujó el GM). La grilla tiene que corresponder a las
 * medidas actuales del mapa y la máscara tiene que ser legible con ella.
 */
export async function saveFog(input: SaveFogInput & { worldId: string }): Promise<Result> {
  const owner = z.object({ worldId: id }).safeParse(input);
  const parsed = saveFogInput.safeParse(input);
  if (!owner.success || !parsed.success) return failure(errors.invalid);
  const { worldId } = owner.data;
  const { mapId, playthroughId, cols, rows, cell, mask } = parsed.data;

  const supabase = await createSupabaseServerClient();
  if (!(await isGm(supabase, worldId))) return failure(errors.notAllowed);

  const size = await readMapSize(supabase, worldId, mapId);
  if (size === null) return failure(errors.notFound);
  if (size === "unusable") return failure(errors.invalid);
  if (!fogMatchesMap({ cols, rows, cell }, size)) return failure(errors.invalid);
  if (unpackMask({ cols, rows, cell }, mask) === null) return failure(errors.invalid);

  const { error, data } = await supabase
    .from("map_fog")
    .update({ cols, rows, cell, mask })
    .eq("map_id", mapId)
    .eq("playthrough_id", playthroughId)
    .eq("world_id", worldId)
    .select("map_id");
  if (error) return fail(error.code);
  if (!data || data.length === 0) return failure(errors.notFound);
  return done();
}

/** Quita la niebla de un mapa para una partida (el mapa vuelve a verse entero). */
export async function disableFog(input: {
  worldId: string;
  mapId: string;
  playthroughId: string;
}): Promise<Result> {
  const parsed = targetInput.safeParse(input);
  if (!parsed.success) return failure(errors.invalid);
  const { worldId, mapId, playthroughId } = parsed.data;

  const supabase = await createSupabaseServerClient();
  if (!(await isGm(supabase, worldId))) return failure(errors.notAllowed);

  const { error, data } = await supabase
    .from("map_fog")
    .delete()
    .eq("map_id", mapId)
    .eq("playthrough_id", playthroughId)
    .eq("world_id", worldId)
    .select("map_id");
  if (error) return fail(error.code);
  if (!data || data.length === 0) return failure(errors.notFound);
  return done();
}

/**
 * Vuelve a pedir la niebla de un mapa para quien mira (el cliente la llama al recibir un aviso en
 * tiempo real). Solo lee, bajo RLS. Ante cualquier fallo (mundo no resuelto, id inválido, excepción) devuelve «sin niebla» con `failed: true`: el
 * cliente que ya tenía una máscara debe conservarla (un fallo no es «se quitó la niebla»).
 */
export async function fetchFog(worldSlug: string, mapId: string): Promise<FogViewer> {
  const failed = (): FogViewer => ({ ...noFog(), failed: true });
  if (!id.safeParse(mapId).success) return failed();
  try {
    const world = await getWorldContext(worldSlug);
    if (!world) return failed();
    return await getFogForViewer(world, mapId);
  } catch {
    return failed();
  }
}
