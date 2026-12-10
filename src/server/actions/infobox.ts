"use server";

import { generateKeyBetween } from "fractional-indexing";
import { refresh } from "next/cache";
import { es } from "@/i18n/es";
import type { Json } from "@/lib/database.types";
import type { Crumb, PageOption } from "@/lib/links/mentions";
import {
  parsePropertyValue,
  propertyConfigSchema,
  propertyKey,
  propertyTypes,
  type PropertyType,
} from "@/lib/infobox/schema";
import { visibilityValueSchema } from "@/lib/visibility";
import { createSupabaseServerClient } from "@/server/supabase";
import type { FormState } from "@/server/actions/worlds";
import { z } from "zod";

// Edición de la Infobox (solo el GM: lo deciden las reglas RLS de la base, R-04).
// Cada acción guarda y refresca la página, que vuelve a pedir la Infobox filtrada.

type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;
/** Un objeto JSON (config y valores siempre son objetos; Zod ya validó su forma). */
type JsonObject = { [key: string]: Json | undefined };

function fail(code: string | undefined): FormState {
  if (code === "42501") return { error: es.worlds.errors.onlyGm };
  if (code === "23514") return { error: es.infobox.errors.invalid };
  return { error: es.worlds.errors.generic };
}

const done = (): FormState => {
  refresh();
  return { error: null };
};

async function lastPosition(
  supabase: Supabase,
  table: "property_definitions" | "infobox_images",
  pageId: string,
) {
  const { data } = await supabase
    .from(table)
    .select("position")
    .eq("page_id", pageId)
    .order("position", { ascending: false })
    .limit(1);
  return generateKeyBetween(data?.[0]?.position ?? null, null);
}

/** La base no comprueba que el calendario de una fecha sea del mundo: se mira aquí. */
async function dateConfigFor(
  supabase: Supabase,
  worldId: string,
  calendarId: string | undefined,
): Promise<JsonObject | null> {
  // guid y no uuid: los ids fijos de los datos de ejemplo no cumplen los bits de versión
  const parsed = z.guid().safeParse(calendarId);
  if (!parsed.success) return null;
  const { data } = await supabase
    .from("calendars")
    .select("id")
    .eq("id", parsed.data)
    .eq("world_id", worldId)
    .maybeSingle();
  return data ? { calendar_id: data.id } : null;
}

/** Añade una propiedad a la Infobox (nace "como la página"). */
export async function addProperty(input: {
  worldId: string;
  pageId: string;
  label: string;
  type: string;
  section?: string;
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
    .eq("page_id", input.pageId);
  const { error } = await supabase.from("property_definitions").insert({
    world_id: input.worldId,
    page_id: input.pageId,
    key: propertyKey(
      label,
      (existing ?? []).map((row) => row.key),
    ),
    label: label.slice(0, 80),
    type: input.type as PropertyType,
    ...(config ? { config } : {}),
    section: input.section?.trim() || null,
    position: await lastPosition(supabase, "property_definitions", input.pageId),
  });
  return error ? fail(error.code) : done();
}

/** Le elige otro calendario a una fecha (el suyo se borró). El número de día no cambia. */
export async function setDateCalendar(propertyId: string, calendarId: string): Promise<FormState> {
  const supabase = await createSupabaseServerClient();
  const { data: property } = await supabase
    .from("property_definitions")
    .select("world_id, type")
    .eq("id", propertyId)
    .maybeSingle();
  if (property?.type !== "date") return fail("23514");
  const config = await dateConfigFor(supabase, property.world_id, calendarId);
  if (!config) return { error: es.calendar.errors.notFound };
  const { error } = await supabase
    .from("property_definitions")
    .update({ config })
    .eq("id", propertyId);
  return error ? fail(error.code) : done();
}

/** Cambia el nombre, la sección o las opciones (select) de una propiedad. */
export async function updateProperty(
  id: string,
  change: { label?: string; section?: string | null; options?: unknown },
): Promise<FormState> {
  const update: { label?: string; section?: string | null; config?: JsonObject } = {};
  if (change.label !== undefined) {
    const label = change.label.trim();
    if (!label) return { error: es.infobox.errors.missingLabel };
    update.label = label.slice(0, 80);
  }
  if (change.section !== undefined) update.section = change.section?.trim() || null;
  if (change.options !== undefined) {
    const config = propertyConfigSchema.safeParse({ options: change.options });
    if (!config.success) return fail("23514");
    update.config = config.data as JsonObject;
  }
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("property_definitions").update(update).eq("id", id);
  return error ? fail(error.code) : done();
}

export async function deleteProperty(id: string): Promise<FormState> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("property_definitions").delete().eq("id", id);
  return error ? fail(error.code) : done();
}

/** Guarda el valor de una propiedad en la página (crea o reemplaza). */
export async function setPropertyValue(input: {
  worldId: string;
  pageId: string;
  propertyId: string;
  type: string;
  value: unknown;
}): Promise<FormState> {
  if (!(propertyTypes as readonly string[]).includes(input.type)) return fail("23514");
  const parsed = parsePropertyValue(input.type as PropertyType, input.value);
  if (!parsed.success) return { error: es.infobox.errors.invalid };

  // Crear o reemplazar a mano: la app solo puede cambiar el valor (no la página ni la propiedad),
  // así que un "upsert" (que reescribe todas las columnas) no está permitido
  const supabase = await createSupabaseServerClient();
  const value = parsed.data as JsonObject;
  const { data: existing } = await supabase
    .from("page_property_values")
    .select("id")
    .eq("page_id", input.pageId)
    .eq("property_id", input.propertyId)
    .maybeSingle();
  const { error } = existing
    ? await supabase.from("page_property_values").update({ value }).eq("id", existing.id)
    : await supabase.from("page_property_values").insert({
        world_id: input.worldId,
        page_id: input.pageId,
        property_id: input.propertyId,
        value,
      });
  return error ? fail(error.code) : done();
}

/** Añade una pestaña de imagen ("Joven", "Fase 2"…). */
export async function addImageTab(input: {
  worldId: string;
  pageId: string;
  label: string;
}): Promise<FormState> {
  const label = input.label.trim();
  if (!label) return { error: es.infobox.errors.missingLabel };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("infobox_images").insert({
    world_id: input.worldId,
    page_id: input.pageId,
    label: label.slice(0, 40),
    position: await lastPosition(supabase, "infobox_images", input.pageId),
  });
  return error ? fail(error.code) : done();
}

export async function updateImageTab(
  id: string,
  change: { label?: string; caption?: string | null; assetId?: string | null },
): Promise<FormState> {
  const update: { label?: string; caption?: string | null; asset_id?: string | null } = {};
  if (change.label !== undefined) {
    const label = change.label.trim();
    if (!label) return { error: es.infobox.errors.missingLabel };
    update.label = label.slice(0, 40);
  }
  if (change.caption !== undefined) update.caption = change.caption?.trim().slice(0, 200) || null;
  if (change.assetId !== undefined) update.asset_id = change.assetId;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("infobox_images").update(update).eq("id", id);
  return error ? fail(error.code) : done();
}

export async function deleteImageTab(id: string): Promise<FormState> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("infobox_images").delete().eq("id", id);
  return error ? fail(error.code) : done();
}

/** Quién ve una fila de la Infobox (nombre y valor) o una pestaña de imagen (PERM-05). */
export async function setInfoboxVisibility(
  target: "property" | "image",
  id: string,
  input: unknown,
): Promise<FormState> {
  const parsed = visibilityValueSchema.safeParse(input);
  if (!parsed.success) return { error: es.infobox.errors.invalid };
  const change = {
    visibility: parsed.data.visibility,
    visible_to: parsed.data.visibility === "custom" ? parsed.data.visibleTo : [],
  };
  const supabase = await createSupabaseServerClient();
  const { error } =
    target === "property"
      ? await supabase.from("property_definitions").update(change).eq("id", id)
      : await supabase.from("infobox_images").update(change).eq("id", id);
  return error ? fail(error.code) : done();
}

/**
 * Quién ve una celda de una columna de colección en esta entrada (PERM-06). Si la celda aún no
 * tiene valor, se crea vacía para poder guardarle la visibilidad.
 */
export async function setCellVisibility(
  cell: { worldId: string; pageId: string; propertyId: string },
  input: unknown,
): Promise<FormState> {
  const parsed = visibilityValueSchema.safeParse(input);
  if (!parsed.success) return { error: es.infobox.errors.invalid };
  const change = {
    visibility: parsed.data.visibility,
    visible_to: parsed.data.visibility === "custom" ? parsed.data.visibleTo : [],
  };
  const supabase = await createSupabaseServerClient();
  const { data: existing } = await supabase
    .from("page_property_values")
    .select("id")
    .eq("page_id", cell.pageId)
    .eq("property_id", cell.propertyId)
    .maybeSingle();
  const { error } = existing
    ? await supabase.from("page_property_values").update(change).eq("id", existing.id)
    : await supabase.from("page_property_values").insert({
        world_id: cell.worldId,
        page_id: cell.pageId,
        property_id: cell.propertyId,
        value: {},
        ...change,
      });
  return error ? fail(error.code) : done();
}

/**
 * Selector de una relación: páginas que quien edita puede ver, por título y alias; si la
 * columna solo admite una colección, solo sus entradas.
 */
export async function findPagesForRelation(
  worldId: string,
  query: string,
  collectionId: string | null,
): Promise<PageOption[]> {
  if (!z.uuid().safeParse(worldId).success) return [];
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("find_pages", {
    p_world_id: worldId,
    p_query: query.slice(0, 200),
    p_limit: collectionId ? 50 : 8,
  });
  let rows = (data ?? []).filter((row) => row.kind === "page");
  if (collectionId && rows.length > 0) {
    const { data: entries } = await supabase
      .from("pages")
      .select("id")
      .eq("collection_id", collectionId)
      .in(
        "id",
        rows.map((row) => row.id),
      );
    const allowed = new Set((entries ?? []).map((entry) => entry.id));
    rows = rows.filter((row) => allowed.has(row.id));
  }
  return rows.slice(0, 8).map((row) => ({
    id: row.id,
    title: row.title,
    icon: row.icon,
    pageKind: row.kind === "folder" ? "folder" : "page",
    matchedAlias: row.matched_alias,
    crumbs: (Array.isArray(row.crumbs) ? row.crumbs : []) as Crumb[],
  }));
}
