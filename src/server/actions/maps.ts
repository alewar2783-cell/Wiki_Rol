"use server";

import { generateKeyBetween } from "fractional-indexing";
import { refresh, revalidatePath } from "next/cache";
import { z } from "zod";
import { es } from "@/i18n/es";
import { MAX_LAYERS, MAX_MAP_SIDE, MAX_PINS } from "@/lib/maps/limits";
import { PIN_COLOR_KEYS, PIN_ICONS } from "@/lib/maps/pins";
import { layerInput, mapInput, pinInput } from "@/lib/maps/schema";
import type { MapData } from "@/lib/maps/types";
import { visibilityValueSchema } from "@/lib/visibility";
import { type FogViewer, getFogForViewer } from "@/server/queries/map-fog";
import { getMapData } from "@/server/queries/maps";
import { getWorldContext } from "@/server/queries/worlds";
import { createSupabaseServerClient } from "@/server/supabase";
import type { FormState } from "@/server/actions/worlds";

// Edición de mapas, capas y pines (solo el GM: lo deciden las reglas RLS y los permisos por columna
// de la base). Cada acción valida con zod ANTES de tocar la base; los límites (12 capas, 300 pines,
// pin dentro de la imagen, destinos del mismo mundo) los impone la base y acá se traducen.

/** Lo que devuelven las acciones: un FormState que además dice si salió bien (y con qué ids). */
type Outcome = FormState & { ok: boolean };

const id = z.uuid();

const failure = (error: string): Outcome => ({ ok: false, error });

/** Traduce el error de la base. `message` solo se mira para repartir los 23514 (los disparadores hablan en español). */
function fail(code: string | undefined, message?: string): Outcome {
  if (code === "42501") return failure(es.maps.errors.onlyGm);
  if (code === "23503") {
    // El nombre de la clave foránea viaja en el mensaje de Postgres: permite decir cuál falló
    if (message?.includes("layer_id")) return failure(es.maps.errors.badLayer);
    if (message && /target_|asset_id|page_id/.test(message)) {
      return failure(es.maps.errors.badTarget);
    }
    return failure(es.maps.errors.badReference);
  }
  if (code === "23514") {
    if (message?.includes("capas")) return failure(es.maps.errors.layerLimit(MAX_LAYERS));
    if (message?.includes("pines")) {
      return failure(
        message.includes("máximo") ? es.maps.errors.pinLimit(MAX_PINS) : es.maps.errors.pinOutside,
      );
    }
    if (message?.includes("dentro de la imagen")) return failure(es.maps.errors.pinOutside);
    if (message?.includes("no coincide")) return failure(es.maps.errors.sizeMismatch);
    return failure(es.maps.errors.invalid);
  }
  return failure(es.maps.errors.generic);
}

const invalid = () => failure(es.maps.errors.invalid);

type Written = { error: { code?: string; message?: string } | null; data: unknown[] | null };

/**
 * Resultado de un UPDATE o DELETE que pidió `.select("id")`: si no cambió ninguna fila (RLS no lo
 * deja, o ya no existe) no salió bien, aunque la base no devuelva error.
 */
function settle(result: Written): Outcome {
  if (result.error) return fail(result.error.code, result.error.message);
  if (!result.data || result.data.length === 0) return failure(es.maps.errors.notFound);
  return done();
}

/** Termina bien: refresca la lista de mapas y la pantalla de cada mapa (de todos los mundos: el patrón no lleva slug). */
function done<T extends object>(extra?: T): Outcome & T {
  refresh();
  revalidatePath("/w/[worldSlug]/mapas", "page");
  revalidatePath("/w/[worldSlug]/mapas/[mapId]", "page");
  return { ok: true, error: null, ...extra } as Outcome & T;
}

const size = z.number().int().min(1).max(MAX_MAP_SIDE);

/** Una clave de orden de `fractional-indexing`: se comprueba generando la siguiente. */
const orderKey = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[0-9A-Za-z]+$/)
  .refine((key) => {
    try {
      generateKeyBetween(key, null);
      return true;
    } catch {
      return false;
    }
  });

// --- Mapas -----------------------------------------------------------------------------------------

const createMapInput = z.object({
  worldId: id,
  name: mapInput.shape.name,
  baseAssetId: id,
  width: size,
  height: size,
});

/** Crea un mapa. Nace oculto: no se manda `visibility` y la base pone «gm». */
export async function createMap(input: {
  worldId: string;
  name: string;
  baseAssetId: string;
  width: number;
  height: number;
}): Promise<Outcome & { mapId?: string }> {
  const parsed = createMapInput.safeParse(input);
  if (!parsed.success) return invalid();
  const mapId = crypto.randomUUID();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("maps").insert({
    id: mapId,
    world_id: parsed.data.worldId,
    name: parsed.data.name,
    base_asset_id: parsed.data.baseAssetId,
    width: parsed.data.width,
    height: parsed.data.height,
  });
  return error ? fail(error.code, error.message) : done({ mapId });
}

const updateMapInput = z.object({
  name: mapInput.shape.name.optional(),
  pageId: id.nullable().optional(),
  expansionId: id.nullable().optional(),
  baseAssetId: id.optional(),
  width: size.optional(),
  height: size.optional(),
});

/** Cambia el mapa. `pageId: null` (o `expansionId: null`) quita la página (o la expansión). */
export async function updateMap(
  mapId: string,
  change: {
    name?: string;
    pageId?: string | null;
    expansionId?: string | null;
    baseAssetId?: string;
    width?: number;
    height?: number;
  },
): Promise<Outcome> {
  const parsed = updateMapInput.safeParse(change);
  if (!id.safeParse(mapId).success || !parsed.success) return invalid();
  const { name, pageId, expansionId, baseAssetId, width, height } = parsed.data;
  const update = {
    ...(name !== undefined && { name }),
    ...(pageId !== undefined && { page_id: pageId }),
    ...(expansionId !== undefined && { expansion_id: expansionId }),
    ...(baseAssetId !== undefined && { base_asset_id: baseAssetId }),
    ...(width !== undefined && { width }),
    ...(height !== undefined && { height }),
  };
  if (Object.keys(update).length === 0) return invalid();
  const supabase = await createSupabaseServerClient();
  return settle(await supabase.from("maps").update(update).eq("id", mapId).select("id"));
}

/**
 * Borra el mapa de verdad: la cascada se lleva sus capas y sus pines (no hay papelera de mapas). La
 * confirmación es cosa de la pantalla.
 */
export async function deleteMap(mapId: string): Promise<Outcome> {
  if (!id.safeParse(mapId).success) return invalid();
  const supabase = await createSupabaseServerClient();
  // Uno del atlas se borra avisando a quien lo tenga abierto. Si no lo es, o falta la migración, sigue como siempre
  const { data: deleted } = await supabase.rpc("delete_atlas_map", { p_map_id: mapId });
  if (deleted) return done();
  return settle(await supabase.from("maps").delete().eq("id", mapId).select("id"));
}

// --- Capas -----------------------------------------------------------------------------------------

const addLayerInput = z.object({
  worldId: id,
  mapId: id,
  name: layerInput.shape.name,
  assetId: id,
  position: orderKey,
});

/** Añade una capa de imagen al mapa (nace oculta). */
export async function addLayer(input: {
  worldId: string;
  mapId: string;
  name: string;
  assetId: string;
  position: string;
}): Promise<Outcome & { layerId?: string }> {
  const parsed = addLayerInput.safeParse(input);
  if (!parsed.success) return invalid();
  const layerId = crypto.randomUUID();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("map_layers").insert({
    id: layerId,
    world_id: parsed.data.worldId,
    map_id: parsed.data.mapId,
    name: parsed.data.name,
    asset_id: parsed.data.assetId,
    position: parsed.data.position,
  });
  return error ? fail(error.code, error.message) : done({ layerId });
}

// (No se usa `layerInput.partial()`: el `default(1)` de la opacidad la reiniciaría al no mandarla.)
const updateLayerInput = z.object({
  name: layerInput.shape.name.optional(),
  opacity: z.number().min(0).max(1).optional(),
  position: orderKey.optional(),
  // F9a: la imagen editada reemplaza a la de la capa (el archivo nuevo es del mismo mundo: lo vigila la base)
  assetId: id.optional(),
});

export async function updateLayer(
  layerId: string,
  change: { name?: string; opacity?: number; position?: string; assetId?: string },
): Promise<Outcome> {
  const parsed = updateLayerInput.safeParse(change);
  if (!id.safeParse(layerId).success || !parsed.success) return invalid();
  const update = {
    ...(parsed.data.assetId !== undefined && { asset_id: parsed.data.assetId }),
    ...(parsed.data.name !== undefined && { name: parsed.data.name }),
    ...(parsed.data.opacity !== undefined && { opacity: parsed.data.opacity }),
    ...(parsed.data.position !== undefined && { position: parsed.data.position }),
  };
  if (Object.keys(update).length === 0) return invalid();
  const supabase = await createSupabaseServerClient();
  return settle(await supabase.from("map_layers").update(update).eq("id", layerId).select("id"));
}

/** Borra la capa. Ojo: sus pines se borran con ella (cascada). */
export async function deleteLayer(layerId: string): Promise<Outcome> {
  if (!id.safeParse(layerId).success) return invalid();
  const supabase = await createSupabaseServerClient();
  return settle(await supabase.from("map_layers").delete().eq("id", layerId).select("id"));
}

// --- Pines -----------------------------------------------------------------------------------------

const pinOwner = z.object({ worldId: id, mapId: id });

/** Añade un pin (nace oculto). El tope de 300 y que caiga dentro de la imagen los vigila la base. */
export async function addPin(
  input: z.infer<typeof pinInput> & { worldId: string; mapId: string },
): Promise<Outcome & { pinId?: string }> {
  const owner = pinOwner.safeParse(input);
  const pin = pinInput.safeParse(input);
  if (!owner.success || !pin.success) return invalid();
  const pinId = crypto.randomUUID();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("map_pins").insert({
    id: pinId,
    world_id: owner.data.worldId,
    map_id: owner.data.mapId,
    layer_id: pin.data.layerId,
    x: pin.data.x,
    y: pin.data.y,
    label: pin.data.label,
    icon: pin.data.icon,
    color: pin.data.color,
    target_page_id: pin.data.targetPageId,
    target_map_id: pin.data.targetMapId,
  });
  return error ? fail(error.code, error.message) : done({ pinId });
}

// Lo mismo que `pinInput`, con todo opcional (el `refine` de «página o mapa, no los dos» se repite abajo)
const updatePinInput = z
  .object({
    layerId: id.nullable(),
    x: z.number().min(0).max(MAX_MAP_SIDE),
    y: z.number().min(0).max(MAX_MAP_SIDE),
    label: pinInput.shape.label,
    icon: z.enum(PIN_ICONS),
    color: z.enum(PIN_COLOR_KEYS),
    targetPageId: id.nullable(),
    targetMapId: id.nullable(),
  })
  .partial()
  .refine((change) => !(change.targetPageId && change.targetMapId), {
    message: "Un pin lleva a una página o a un mapa, no a los dos",
    path: ["targetMapId"],
  });

/**
 * Cambia un pin. Poner un destino de página libera el de mapa (y al revés): un pin lleva a uno solo.
 */
export async function updatePin(
  pinId: string,
  change: Partial<z.infer<typeof pinInput>>,
): Promise<Outcome> {
  const parsed = updatePinInput.safeParse(change);
  if (!id.safeParse(pinId).success || !parsed.success) return invalid();
  const c = parsed.data;
  const update = {
    ...(c.layerId !== undefined && { layer_id: c.layerId }),
    ...(c.x !== undefined && { x: c.x }),
    ...(c.y !== undefined && { y: c.y }),
    ...(c.label !== undefined && { label: c.label }),
    ...(c.icon !== undefined && { icon: c.icon }),
    ...(c.color !== undefined && { color: c.color }),
    ...(c.targetPageId !== undefined && { target_page_id: c.targetPageId }),
    ...(c.targetMapId !== undefined && { target_map_id: c.targetMapId }),
    ...(c.targetPageId && c.targetMapId === undefined && { target_map_id: null }),
    ...(c.targetMapId && c.targetPageId === undefined && { target_page_id: null }),
  };
  if (Object.keys(update).length === 0) return invalid();
  const supabase = await createSupabaseServerClient();
  return settle(await supabase.from("map_pins").update(update).eq("id", pinId).select("id"));
}

export async function deletePin(pinId: string): Promise<Outcome> {
  if (!id.safeParse(pinId).success) return invalid();
  const supabase = await createSupabaseServerClient();
  return settle(await supabase.from("map_pins").delete().eq("id", pinId).select("id"));
}

// --- Visibilidad y bloque --------------------------------------------------------------------------

/** Quién ve un mapa, una capa o un pin (PERM-05). Nunca «private»: la base tampoco lo admite. */
export async function setMapVisibility(
  target: "map" | "layer" | "pin",
  targetId: string,
  input: unknown,
): Promise<Outcome> {
  if (target !== "map" && target !== "layer" && target !== "pin") return invalid();
  const parsed = visibilityValueSchema.safeParse(input);
  if (!parsed.success || !id.safeParse(targetId).success) return invalid();
  const change = {
    visibility: parsed.data.visibility,
    visible_to: parsed.data.visibility === "custom" ? parsed.data.visibleTo : [],
  };
  const supabase = await createSupabaseServerClient();
  return settle(
    target === "map"
      ? await supabase.from("maps").update(change).eq("id", targetId).select("id")
      : target === "layer"
        ? await supabase.from("map_layers").update(change).eq("id", targetId).select("id")
        : await supabase.from("map_pins").update(change).eq("id", targetId).select("id"),
  );
}

/**
 * Los datos de un mapa para el bloque «Mapa» de una página, con la niebla que ve quien mira (F9b).
 * null si no se ve: «Mapa no disponible».
 */
export async function loadMapEmbed(
  worldSlug: string,
  mapId: string,
): Promise<{ data: MapData; fog: FogViewer } | null> {
  const data = await getMapData(worldSlug, mapId);
  if (!data) return null;
  const world = await getWorldContext(worldSlug);
  if (!world) return null;
  // Un fallo de la niebla nunca esconde un mapa que sí se ve: sin niebla, y avisando de que falló
  try {
    return { data, fog: await getFogForViewer(world, mapId) };
  } catch {
    return { data, fog: { fog: null, editable: null, reason: null, failed: true } };
  }
}
