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
}): Promise<FormState> {
  const label = input.label.trim();
  if (!label) return { error: es.infobox.errors.missingLabel };
  if (!(propertyTypes as readonly string[]).includes(input.type)) return fail("23514");
  const supabase = await createSupabaseServerClient();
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

/** Nueva entrada: una página dentro de la carpeta de la colección. Nace oculta (R-06). */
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
  const pageId = crypto.randomUUID();
  const { error } = await supabase.from("pages").insert({
    id: pageId,
    world_id: input.worldId,
    parent_id: input.rootPageId,
    collection_id: input.collectionId,
    title,
    position: generateKeyBetween(last?.[0]?.position ?? null, null),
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
