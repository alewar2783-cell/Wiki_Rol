import "server-only";
import { z } from "zod";
import {
  maskPins,
  PIN_COLORS,
  PIN_ICONS,
  type PinColorKey,
  type PinIconKey,
} from "@/lib/maps/pins";
import type { MapData, MapLayer, MapSummary, RawPin } from "@/lib/maps/types";
import { parsePageIcon } from "@/lib/theme/page-icon";
import { getEditedSources } from "@/server/queries/edited-assets";
import { createSupabaseServerClient } from "@/server/supabase";

// Lectura de mapas (F8b). Todo va con el cliente del usuario: RLS decide qué mapas, capas, pines y
// destinos existen para quien mira. Las columnas de visibilidad no se leen nunca (la base no las
// concede): por eso cada consulta nombra sus columnas, y el GM obtiene las suyas por el RPC.

const isUuid = (value: string) => z.uuid().safeParse(value).success;

const MAP_COLUMNS = "id, world_id, name, page_id, base_asset_id, width, height, expansion_id";
const LAYER_COLUMNS = "id, name, asset_id, opacity, position";
const PIN_COLUMNS = "id, layer_id, x, y, label, icon, color, target_page_id, target_map_id";

const iconKey = (value: string): PinIconKey =>
  (PIN_ICONS as readonly string[]).includes(value) ? (value as PinIconKey) : "pin";
const colorKey = (value: string): PinColorKey =>
  Object.hasOwn(PIN_COLORS, value) ? (value as PinColorKey) : "gold";

/**
 * Un mapa listo para dibujar, o null si no existe o quien mira no lo ve (RLS).
 *
 * - Las capas son solo las que la base devuelve (las ocultas no llegan); un pin de una capa que no
 *   vino se descarta aunque la base lo hubiera devuelto.
 * - Un pin hacia una página o un mapa que quien mira no ve (oculto, de otro mundo) sale «???», sin
 *   id ni nombre del destino (S-06, PERM-03).
 */
export async function getMapData(worldSlug: string, mapId: string): Promise<MapData | null> {
  if (!isUuid(mapId)) return null;
  const supabase = await createSupabaseServerClient();

  const { data: world } = await supabase
    .from("worlds")
    .select("id")
    .eq("slug", worldSlug)
    .maybeSingle();
  if (!world) return null;

  const { data: map } = await supabase
    .from("maps")
    .select(MAP_COLUMNS)
    .eq("id", mapId)
    .eq("world_id", world.id)
    .maybeSingle();
  if (!map) return null;

  const [layersResult, pinsResult] = await Promise.all([
    supabase
      .from("map_layers")
      .select(LAYER_COLUMNS)
      .eq("map_id", map.id)
      .order("position", { ascending: true }),
    supabase
      .from("map_pins")
      .select(PIN_COLUMNS)
      .eq("map_id", map.id)
      .order("created_at", { ascending: true }),
  ]);

  // `position` es la clave fraccionaria de la base, tal cual (la lista ya viene en orden de apilado)
  const layers: MapLayer[] = (layersResult.data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    assetId: row.asset_id,
    opacity: Number(row.opacity),
    position: row.position,
  }));
  const layerIds = new Set(layers.map((layer) => layer.id));

  const rawPins: RawPin[] = (pinsResult.data ?? [])
    .filter((row) => row.layer_id === null || layerIds.has(row.layer_id))
    .map((row) => ({
      id: row.id,
      layerId: row.layer_id,
      x: row.x,
      y: row.y,
      label: row.label,
      icon: iconKey(row.icon),
      color: colorKey(row.color),
      targetPageId: row.target_page_id,
      targetMapId: row.target_map_id,
    }));

  const pageIds = new Set(rawPins.flatMap((pin) => (pin.targetPageId ? [pin.targetPageId] : [])));
  if (map.page_id) pageIds.add(map.page_id);
  const mapIds = new Set(rawPins.flatMap((pin) => (pin.targetMapId ? [pin.targetMapId] : [])));

  // Qué destinos ve quien mira: lo que la base devuelve, y nada más. Solo del mundo del mapa.
  // (`pages.deleted_at` no se puede pedir: la base no lo concede. Para un jugador, RLS ya deja fuera
  // las páginas en la papelera; el GM ve las de su mundo.)
  const [pagesResult, mapsResult] = await Promise.all([
    pageIds.size > 0
      ? supabase
          .from("pages")
          .select("id, title, icon")
          .eq("world_id", map.world_id)
          .in("id", [...pageIds])
      : null,
    mapIds.size > 0
      ? supabase
          .from("maps")
          .select("id, name")
          .eq("world_id", map.world_id)
          .in("id", [...mapIds])
      : null,
  ]);
  const pages = new Map((pagesResult?.data ?? []).map((row) => [row.id, row]));
  const maps = new Map((mapsResult?.data ?? []).map((row) => [row.id, { name: row.name }]));

  const pins = maskPins(rawPins, {
    pages: new Map(
      [...pages].map(([id, row]) => {
        const icon = parsePageIcon(row.icon);
        // Una imagen no entra en un pin: queda el ícono genérico
        const drawable = icon.kind === "emoji" || icon.kind === "gallery";
        return [id, { icon: drawable ? row.icon : null }];
      }),
    ),
    maps,
  });

  const page = map.page_id ? pages.get(map.page_id) : undefined;
  return {
    id: map.id,
    worldId: map.world_id,
    name: map.name,
    width: map.width,
    height: map.height,
    baseAssetId: map.base_asset_id,
    page: page ? { id: page.id, title: page.title } : null,
    expansionId: map.expansion_id,
    layers,
    pins,
  };
}

/** Los mapas del mundo que quien mira puede ver (la lista de /mapas). */
export async function getMapList(worldId: string): Promise<MapSummary[]> {
  if (!isUuid(worldId)) return [];
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("maps")
    .select("id, name, base_asset_id, expansion_id")
    .eq("world_id", worldId)
    .order("name", { ascending: true });
  const rows = data ?? [];

  const expansionIds = [
    ...new Set(rows.flatMap((row) => (row.expansion_id ? [row.expansion_id] : []))),
  ];
  const names = new Map<string, string>();
  if (expansionIds.length > 0) {
    const { data: expansions } = await supabase
      .from("expansions")
      .select("id, name")
      .in("id", expansionIds);
    for (const expansion of expansions ?? []) names.set(expansion.id, expansion.name);
  }

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    baseAssetId: row.base_asset_id,
    expansionName: row.expansion_id ? (names.get(row.expansion_id) ?? null) : null,
  }));
}

export type MapAudience = { visibility: "gm" | "all" | "custom"; visibleTo: string[] };
/** La visibilidad propia (la que puso el GM) de un mapa, sus capas y sus pines. Solo llega al GM. */
export type MapGmInfo = {
  map: MapAudience & { expansionId: string | null };
  layers: Record<string, MapAudience>;
  pins: Record<string, MapAudience>;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const audience = (value: unknown): MapAudience => {
  const raw = isRecord(value) ? value : {};
  const visibility =
    raw.visibility === "all" || raw.visibility === "custom" ? raw.visibility : "gm";
  const visibleTo = Array.isArray(raw.visibleTo)
    ? raw.visibleTo.filter((item): item is string => typeof item === "string")
    : [];
  return { visibility, visibleTo };
};

const audiences = (value: unknown): Record<string, MapAudience> =>
  isRecord(value)
    ? Object.fromEntries(Object.entries(value).map(([id, one]) => [id, audience(one)]))
    : {};

/** La visibilidad que puso el GM (la base no deja leer esas columnas). Null si no es el GM del mundo. */
export async function getMapGmInfo(mapId: string): Promise<MapGmInfo | null> {
  if (!isUuid(mapId)) return null;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("map_visibility_info", { p_map_id: mapId });
  if (error || !isRecord(data) || !isRecord(data.map)) return null;
  return {
    map: {
      ...audience(data.map),
      expansionId: typeof data.map.expansionId === "string" ? data.map.expansionId : null,
    },
    layers: audiences(data.layers),
    pins: audiences(data.pins),
  };
}

/**
 * Los títulos de unas páginas del mundo, por id (el panel de edición del GM muestra a dónde lleva
 * cada pin). Con el cliente del usuario: lo que RLS no deja ver no aparece.
 */
export async function getPageTitles(
  worldId: string,
  pageIds: string[],
): Promise<Record<string, string>> {
  const ids = [...new Set(pageIds)].filter(isUuid);
  if (!isUuid(worldId) || ids.length === 0) return {};
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("pages")
    .select("id, title")
    .eq("world_id", worldId)
    .in("id", ids);
  return Object.fromEntries((data ?? []).map((row) => [row.id, row.title]));
}

/** Qué imágenes de un mapa son el resultado de una edición (se puede «volver a la original») y cuánto miden. */
export type MapEditedFlags = {
  baseEdited: boolean;
  /** Por id de capa. */
  layers: Record<string, boolean>;
  /** Medidas de la imagen de cada capa (`null`: no se conocen o no se ven); el botón «Editar imagen» las necesita. */
  layerSizes: Record<string, { width: number | null; height: number | null }>;
};

/**
 * Si la imagen base y cada capa salieron del editor de imágenes (F9a), y lo que miden las capas. `image_edits`
 * es solo del GM: para un jugador RLS devuelve 0 filas y todo sale `false` (la fila, con sus anotaciones,
 * nunca le llega).
 */
export async function getMapEditedFlags(map: {
  baseAssetId: string;
  layers: { id: string; assetId: string }[];
}): Promise<MapEditedFlags> {
  const layerAssetIds = map.layers.map((layer) => layer.assetId);
  const [edited, sizes] = await Promise.all([
    getEditedSources([map.baseAssetId, ...layerAssetIds]),
    layerAssetIds.length > 0 ? layerAssetSizes(layerAssetIds) : Promise.resolve(new Map()),
  ]);
  return {
    baseEdited: map.baseAssetId in edited,
    layers: Object.fromEntries(map.layers.map((layer) => [layer.id, layer.assetId in edited])),
    layerSizes: Object.fromEntries(
      map.layers.map((layer) => [
        layer.id,
        sizes.get(layer.assetId) ?? { width: null, height: null },
      ]),
    ),
  };
}

async function layerAssetSizes(assetIds: string[]) {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("assets")
    .select("id, width, height")
    .in("id", [...new Set(assetIds)]);
  return new Map((data ?? []).map((row) => [row.id, { width: row.width, height: row.height }]));
}
