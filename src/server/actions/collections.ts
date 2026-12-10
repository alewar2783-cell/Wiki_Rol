"use server";

import { generateKeyBetween } from "fractional-indexing";
import { refresh } from "next/cache";
import { z } from "zod";
import { es } from "@/i18n/es";
import type { Json } from "@/lib/database.types";
import {
  parsePropertyValue,
  propertyConfigSchema,
  propertyKey,
  propertyTypes,
  type PropertyType,
} from "@/lib/infobox/schema";
import { viewConfigSchema, viewKinds } from "@/lib/collections/views";
import { type ImageInfo, getImageUrls } from "@/server/queries/assets";
import {
  type CollectionData,
  collectionAssetIds,
  getCollection,
} from "@/server/queries/collections";
import { dateConfigFor } from "@/server/date-config";
import { getDefaultTemplateId } from "@/server/queries/templates";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";
import { createSupabaseServerClient } from "@/server/supabase";
import type { FormState } from "@/server/actions/worlds";

// Colecciones (DB-01..03, DB-07): solo el GM cambia el esquema y las entradas (lo deciden las
// reglas RLS de la base). Cada acción refresca la página, que vuelve a pedir la tabla filtrada.

type JsonObject = { [key: string]: Json | undefined };
const id = z.uuid();
const MAX_BULK = 500;

function fail(code: string | undefined): FormState {
  if (code === "42501") return { error: es.worlds.errors.onlyGm };
  if (code === "23514" || code === "22023") return { error: es.infobox.errors.invalid };
  return { error: es.worlds.errors.generic };
}

const done = (): FormState => {
  refresh();
  return { error: null };
};

/**
 * Convierte una carpeta (o página, que pasa a carpeta) en colección. Sus subpáginas pasan a ser
 * sus primeras entradas.
 */
export async function makeCollection(worldId: string, pageId: string): Promise<FormState> {
  if (!id.safeParse(worldId).success || !id.safeParse(pageId).success) return fail("23514");
  const supabase = await createSupabaseServerClient();
  const { error: kindError } = await supabase
    .from("pages")
    .update({ kind: "folder" })
    .eq("id", pageId);
  if (kindError) return fail(kindError.code);
  const collectionId = crypto.randomUUID();
  const { error } = await supabase
    .from("collections")
    .insert({ id: collectionId, world_id: worldId, root_page_id: pageId });
  if (error) return fail(error.code);
  const { error: entriesError } = await supabase
    .from("pages")
    .update({ collection_id: collectionId })
    .eq("parent_id", pageId)
    .eq("kind", "page")
    .is("collection_id", null);
  return entriesError ? fail(entriesError.code) : done();
}

/** Deja de ser colección: las entradas siguen siendo páginas, pero se borran sus columnas. */
export async function removeCollection(collectionId: string): Promise<FormState> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("collections").delete().eq("id", collectionId);
  return error ? fail(error.code) : done();
}

async function lastColumnPosition(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  collectionId: string,
) {
  const { data } = await supabase
    .from("property_definitions")
    .select("position")
    .eq("collection_id", collectionId)
    .order("position", { ascending: false })
    .limit(1);
  return generateKeyBetween(data?.[0]?.position ?? null, null);
}

/** Añade una columna (aparece en la Infobox de todas las entradas). */
export async function addColumn(input: {
  worldId: string;
  collectionId: string;
  label: string;
  type: string;
  /** Obligatorio si es una fecha. */
  calendarId?: string;
}): Promise<FormState> {
  const label = input.label.trim();
  if (!label) return { error: es.infobox.errors.missingLabel };
  if (!(propertyTypes as readonly string[]).includes(input.type)) return fail("23514");
  const supabase = await createSupabaseServerClient();
  let config: JsonObject | null = null;
  if (input.type === "date") {
    config = await dateConfigFor(supabase, input.worldId, input.calendarId);
    if (!config) return { error: es.calendar.errors.notFound };
  }
  const { data: existing } = await supabase
    .from("property_definitions")
    .select("key")
    .eq("collection_id", input.collectionId);
  const { error } = await supabase.from("property_definitions").insert({
    world_id: input.worldId,
    collection_id: input.collectionId,
    key: propertyKey(
      label,
      (existing ?? []).map((row) => row.key),
    ),
    label: label.slice(0, 80),
    type: input.type as PropertyType,
    ...(config ? { config } : {}),
    position: await lastColumnPosition(supabase, input.collectionId),
  });
  return error ? fail(error.code) : done();
}

/** Mueve una columna entre otras dos (posiciones de sus vecinas; null = al principio o al final). */
export async function moveColumn(
  columnId: string,
  before: string | null,
  after: string | null,
): Promise<FormState> {
  let position: string;
  try {
    position = generateKeyBetween(before, after);
  } catch {
    return fail("23514");
  }
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("property_definitions")
    .update({ position })
    .eq("id", columnId);
  return error ? fail(error.code) : done();
}

/** Configuración de una relación: colección destino (null = cualquier página) y si admite varias. */
export async function setRelationConfig(
  columnId: string,
  config: { collectionId: string | null; multiple: boolean },
): Promise<FormState> {
  const parsed = propertyConfigSchema.safeParse({
    ...(config.collectionId ? { collection_id: config.collectionId } : {}),
    multiple: config.multiple,
  });
  if (!parsed.success) return fail("23514");
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("property_definitions")
    .update({ config: parsed.data as JsonObject })
    .eq("id", columnId);
  return error ? fail(error.code) : done();
}

/**
 * Nueva entrada: una página dentro de la carpeta de la colección, desde su plantilla por defecto
 * si tiene (TPL-04). Nace oculta (R-06).
 */
export async function createEntry(input: {
  worldId: string;
  collectionId: string;
  rootPageId: string;
  title: string;
}): Promise<{ id: string } | { error: string }> {
  const title = input.title.trim().slice(0, 200);
  if (!title) return { error: es.worlds.errors.missingName };
  const supabase = await createSupabaseServerClient();
  const { data: last } = await supabase
    .from("pages")
    .select("position")
    .eq("parent_id", input.rootPageId)
    .order("position", { ascending: false })
    .limit(1);
  const position = generateKeyBetween(last?.[0]?.position ?? null, null);
  const templateId = await getDefaultTemplateId(input.collectionId);
  if (templateId) {
    const { data, error } = await supabase.rpc("create_page_from_template", {
      p_template_id: templateId,
      p_title: title,
      p_collection_id: input.collectionId,
      p_position: position,
    });
    if (error || !data) return { error: fail(error?.code).error ?? es.worlds.errors.generic };
    refresh();
    return { id: data };
  }
  const pageId = crypto.randomUUID();
  const { error } = await supabase.from("pages").insert({
    id: pageId,
    world_id: input.worldId,
    parent_id: input.rootPageId,
    collection_id: input.collectionId,
    title,
    position,
  });
  if (error) return { error: fail(error.code).error ?? es.worlds.errors.generic };
  refresh();
  return { id: pageId };
}

/** Edición masiva (DB-07): el mismo valor en una columna de varias entradas. */
export async function setCellValues(input: {
  worldId: string;
  pageIds: string[];
  propertyId: string;
  type: string;
  value: unknown;
}): Promise<FormState> {
  if (!(propertyTypes as readonly string[]).includes(input.type)) return fail("23514");
  const pageIds = input.pageIds.filter((pageId) => id.safeParse(pageId).success).slice(0, MAX_BULK);
  const parsed = parsePropertyValue(input.type as PropertyType, input.value);
  if (!parsed.success || pageIds.length === 0) return { error: es.infobox.errors.invalid };
  const value = parsed.data as JsonObject;

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("set_cell_values", {
    p_property_id: input.propertyId,
    p_page_ids: pageIds,
    p_value: value,
  });
  if (error) return fail(error.code);
  return done();
}

/** Revelar a todos u ocultar varias entradas a la vez. */
export async function setEntriesVisibility(
  pageIds: string[],
  visibility: "all" | "gm",
): Promise<FormState> {
  const ids = pageIds.filter((pageId) => id.safeParse(pageId).success).slice(0, MAX_BULK);
  if (ids.length === 0) return { error: null };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("set_pages_visibility", {
    p_page_ids: ids,
    p_visibility: visibility,
  });
  return error ? fail(error.code) : done();
}

const viewInput = z.object({
  name: z.string().trim().min(1).max(60),
  kind: z.enum(viewKinds),
  config: viewConfigSchema,
});

/** Guarda cómo se está mirando la colección como una vista nueva (DB-10). */
export async function createView(input: {
  worldId: string;
  collectionId: string;
  name: string;
  kind: string;
  config: unknown;
}): Promise<{ id: string } | { error: string }> {
  const parsed = viewInput.safeParse(input);
  if (!parsed.success) return { error: es.collections.errors.viewName };
  const supabase = await createSupabaseServerClient();
  const { data: last } = await supabase
    .from("collection_views")
    .select("position")
    .eq("collection_id", input.collectionId)
    .order("position", { ascending: false })
    .limit(1);
  const viewId = crypto.randomUUID();
  const { error } = await supabase.from("collection_views").insert({
    id: viewId,
    world_id: input.worldId,
    collection_id: input.collectionId,
    name: parsed.data.name,
    kind: parsed.data.kind,
    config: parsed.data.config as JsonObject,
    position: generateKeyBetween(last?.[0]?.position ?? null, null),
  });
  if (error) return { error: fail(error.code).error ?? es.worlds.errors.generic };
  refresh();
  return { id: viewId };
}

/** Guarda los cambios de una vista (o le cambia el nombre). */
export async function updateView(
  viewId: string,
  change: { name?: string; kind?: string; config?: unknown },
): Promise<FormState> {
  const parsed = viewInput.partial().safeParse(change);
  if (!parsed.success) return { error: es.collections.errors.viewName };
  const update: { name?: string; kind?: string; config?: JsonObject } = {};
  if (parsed.data.name !== undefined) update.name = parsed.data.name;
  if (parsed.data.kind !== undefined) update.kind = parsed.data.kind;
  if (parsed.data.config !== undefined) update.config = parsed.data.config as JsonObject;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("collection_views").update(update).eq("id", viewId);
  return error ? fail(error.code) : done();
}

export async function deleteView(viewId: string): Promise<FormState> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("collection_views").delete().eq("id", viewId);
  return error ? fail(error.code) : done();
}

export type CollectionEmbedData = { data: CollectionData; images: Record<string, ImageInfo> };

/**
 * Una colección para mostrarla dentro de otra página (ED-09), filtrada como la vería quien lee
 * ("Ver como…" incluido). null si no existe o no ve su carpeta.
 */
export async function loadCollectionEmbed(
  worldSlug: string,
  collectionId: string,
): Promise<CollectionEmbedData | null> {
  if (!id.safeParse(collectionId).success) return null;
  const world = await getWorldContext(worldSlug);
  if (!world) return null;
  const viewAs = await getViewAs(world);
  const data = await getCollection(collectionId, viewAs?.id);
  if (!data) return null;
  return { data, images: await getImageUrls(collectionAssetIds(data)) };
}
