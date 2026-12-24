"use server";

import { z } from "zod";
import { EXPORT_TABLES, WORLD_ROW } from "@/lib/export/tables";
import { getWorldContext } from "@/server/queries/worlds";
import { createSupabaseServerClient } from "@/server/supabase";

// Exportar el mundo (F12a). Solo el GM; con SU sesión. Las filas salen de las funciones `export_world_count` y `export_world_rows` (migración 20261216130000), que revisan que sea GM del mundo. Las tres acciones devuelven
// null ante una entrada inválida, un usuario que no es GM o un error: nunca dicen por qué. Solo LEEN (nunca
// escriben, ni en `maps` ni en `map_fog`).

const BUCKET = "world-assets";
const CHUNK = 1000;
const MAX_CHUNK_CHARS = 3_000_000;
const MAX_URLS = 50;
const URL_SECONDS = 10 * 60;

const slugSchema = z.string().min(1).max(200);
const idsSchema = z.array(z.uuid()).max(MAX_URLS);

const ALL_TABLES = [WORLD_ROW, ...EXPORT_TABLES];

async function gmWorld(worldSlug: string) {
  const parsed = slugSchema.safeParse(worldSlug);
  if (!parsed.success) return null;
  const world = await getWorldContext(parsed.data);
  if (!world || world.myRole !== "gm") return null;
  return world;
}

export async function exportWorldPlan(worldSlug: string): Promise<{
  worldId: string;
  tables: { name: string; count: number }[];
  files: { id: string; path: string; mime: string; size: number }[];
  totalFileBytes: number;
  schemaVersion: string;
} | null> {
  const world = await gmWorld(worldSlug);
  if (!world) return null;
  try {
    const supabase = await createSupabaseServerClient();
    const { data: schemaVersion, error: versionError } = await supabase.rpc("app_schema_version");
    if (versionError || !schemaVersion) return null;

    const tables: { name: string; count: number }[] = [];
    for (const t of ALL_TABLES) {
      const { data, error } = await supabase.rpc(
        "export_world_count" as never,
        { p_world_id: world.id, p_table: t.name } as never,
      );
      if (error) return null;
      tables.push({ name: t.name, count: Number(data ?? 0) });
    }

    // Los archivos (sin papelera), de a 1 000 porque la API corta ahí.
    const files: { id: string; path: string; mime: string; size: number }[] = [];
    for (let offset = 0; ; offset += CHUNK) {
      const { data, error } = await supabase
        .from("assets")
        .select("id, storage_path, mime, size_bytes")
        .eq("world_id", world.id)
        .is("deleted_at", null)
        .order("id")
        .range(offset, offset + CHUNK - 1);
      if (error || !data) return null;
      for (const a of data) {
        files.push({ id: a.id, path: a.storage_path, mime: a.mime, size: a.size_bytes ?? 0 });
      }
      if (data.length < CHUNK) break;
    }

    const totalFileBytes = files.reduce((sum, f) => sum + f.size, 0);
    return { worldId: world.id, tables, files, totalFileBytes, schemaVersion };
  } catch {
    return null;
  }
}

export async function exportWorldChunk(
  worldSlug: string,
  table: string,
  offset: number,
): Promise<{ rows: Record<string, unknown>[]; next: number | null } | null> {
  const spec = ALL_TABLES.find((t) => t.name === table);
  if (!spec) return null;
  if (!Number.isInteger(offset) || offset < 0) return null;
  const world = await gmWorld(worldSlug);
  if (!world) return null;
  try {
    const supabase = await createSupabaseServerClient();
    // Por una función de la base (solo GM): el rol normal no puede leer todas las columnas con `select *`.
    const { data, error } = await supabase.rpc(
      "export_world_rows" as never,
      {
        p_world_id: world.id,
        p_table: spec.name,
        p_order: spec.order,
        p_offset: offset,
        p_limit: CHUNK,
      } as never,
    );
    if (error || !Array.isArray(data)) return null;

    const raw = data as unknown as Record<string, unknown>[];
    const omit = spec.omit ?? [];
    // Presupuesto de bytes: la respuesta de una Server Action no puede pasar de ~4,5 MB, y hay tablas anchas.
    const rows: Record<string, unknown>[] = [];
    let used = 0;
    let consumed = 0;
    for (const r of raw) {
      const size = JSON.stringify(r).length;
      if (consumed > 0 && used + size > MAX_CHUNK_CHARS) break;
      used += size;
      consumed += 1;
      if (r.deleted_at != null) continue;
      if (omit.length === 0) {
        rows.push(r);
      } else {
        const copy = { ...r };
        for (const col of omit) delete copy[col];
        rows.push(copy);
      }
    }
    const more = consumed < raw.length || raw.length === CHUNK;
    return { rows, next: more ? offset + consumed : null };
  } catch {
    return null;
  }
}

export async function exportWorldFileUrls(
  worldSlug: string,
  assetIds: string[],
): Promise<Record<string, string> | null> {
  const ids = idsSchema.safeParse(assetIds);
  if (!ids.success) return null;
  const world = await gmWorld(worldSlug);
  if (!world) return null;
  if (ids.data.length === 0) return {};
  try {
    const supabase = await createSupabaseServerClient();
    // Solo assets de ESTE mundo y fuera de la papelera: un id ajeno simplemente no aparece.
    const { data, error } = await supabase
      .from("assets")
      .select("id, storage_path")
      .eq("world_id", world.id)
      .is("deleted_at", null)
      .in("id", ids.data);
    if (error || !data) return null;

    const out: Record<string, string> = {};
    await Promise.all(
      data.map(async (a) => {
        const { data: signed } = await supabase.storage
          .from(BUCKET)
          .createSignedUrl(a.storage_path, URL_SECONDS);
        if (signed?.signedUrl) out[a.id] = signed.signedUrl;
      }),
    );
    return out;
  } catch {
    return null;
  }
}
