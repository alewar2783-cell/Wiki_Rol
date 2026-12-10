import "server-only";
import type { Column, Entry } from "@/lib/collections/table";
import { parseViewConfig, type SavedView, type ViewKind } from "@/lib/collections/views";
import type { PropertyType } from "@/lib/infobox/schema";
import { calendarFields, getCalendarFinder } from "@/server/queries/calendars";
import { readConfig } from "@/server/queries/infobox";
import { createSupabaseServerClient } from "@/server/supabase";

export type CollectionData = {
  id: string;
  rootPageId: string;
  title: string;
  icon: string | null;
  columns: Column[];
  entries: Entry[];
  views: SavedView[];
};

type Raw = Record<string, unknown>;
const text = (value: unknown) => (typeof value === "string" ? value : null);
const object = (value: unknown) =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Raw) : {};

/**
 * Una colección con las columnas y entradas que el usuario puede ver (get_collection_entries).
 * null si no existe o no ve su carpeta. `viewAs`: "Ver como…" del GM (ROLE-08).
 */
export async function getCollection(
  collectionId: string,
  viewAs?: string | null,
): Promise<CollectionData | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("get_collection_entries", {
    p_collection_id: collectionId,
    ...(viewAs ? { p_as_participation: viewAs } : {}),
  });
  if (!data || typeof data !== "object") return null;
  const raw = data as { collection?: Raw; columns?: Raw[]; entries?: Raw[]; views?: Raw[] };
  const collection = object(raw.collection);
  const findCalendar = await getCalendarFinder(
    (raw.columns ?? []).some((row) => row.type === "date")
      ? await getCollectionWorld(collectionId)
      : null,
    viewAs,
  );

  return {
    id: String(collection.id),
    rootPageId: String(collection.root_page_id),
    title: String(collection.title ?? ""),
    icon: text(collection.icon),
    columns: (raw.columns ?? []).map((row) => ({
      id: String(row.id),
      key: String(row.key),
      label: String(row.label),
      type: row.type as PropertyType,
      ...readConfig(row.config),
      ...calendarFields(row.type, row.config, findCalendar),
      position: String(row.position),
      visibility: text(row.visibility),
      visibleTo: Array.isArray(row.visible_to) ? row.visible_to.map(String) : [],
    })),
    entries: (raw.entries ?? []).map((row) => ({
      id: String(row.id),
      title: String(row.title),
      icon: text(row.icon),
      knownByActive: row.known_by_active !== false,
      visibility: text(row.visibility),
      cells: object(row.cells) as Entry["cells"],
      cellVisibility: object(row.cell_visibility) as Entry["cellVisibility"],
      cover: text(row.cover),
      expansion: text(row.expansion),
    })),
    views: (raw.views ?? []).map((row) => ({
      id: String(row.id),
      name: String(row.name),
      kind: (row.kind === "gallery" ? "gallery" : "table") as ViewKind,
      position: String(row.position),
      config: parseViewConfig(row.config),
    })),
  };
}

async function getCollectionWorld(collectionId: string): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("collections")
    .select("world_id")
    .eq("id", collectionId)
    .maybeSingle();
  return data?.world_id ?? null;
}

/** Las imágenes que usan las portadas y las celdas de tipo imagen (para sus URLs firmadas). */
export function collectionAssetIds(data: CollectionData): string[] {
  const imageColumns = data.columns.filter((column) => column.type === "image");
  return data.entries.flatMap((entry) => [
    ...(entry.cover ? [entry.cover] : []),
    ...imageColumns.flatMap((column) => {
      const id = entry.cells[column.id]?.asset_id;
      return typeof id === "string" ? [id] : [];
    }),
  ]);
}
