"use server";

import { z } from "zod";
import { EXPORT_TABLES, exportFilterColumn, WORLD_ROW } from "@/lib/export/tables";
import { getWorldContext } from "@/server/queries/worlds";
import { createSupabaseServerClient } from "@/server/supabase";

// Exportar el mundo (F12a). Solo el GM; con SU sesión, así que RLS sigue mandando. Las tres acciones devuelven
// null ante una entrada inválida, un usuario que no es GM o un error: nunca dicen por qué. Solo LEEN (nunca
// escriben, ni en `maps` ni en `map_fog`).

const BUCKET = "world-assets";
const CHUNK = 1000;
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
} | null> {
  const world = await gmWorld(worldSlug);
  if (!world) return null;
  try {
    const supabase = await createSupabaseServerClient();

    const tables: { name: string; count: number }[] = [];
    for (const t of ALL_TABLES) {
      const { count, error } = await supabase
        .from(t.name as never)
        .select("*", { count: "exact", head: true })
        .eq(exportFilterColumn(t), world.id);
      if (error) return null;
      tables.push({ name: t.name, count: count ?? 0 });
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
    return { worldId: world.id, tables, files, totalFileBytes };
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
    let query = supabase
      .from(spec.name as never)
      .select("*")
      .eq(exportFilterColumn(spec), world.id);
    for (const col of spec.order) query = query.order(col);
    const { data, error } = await query.range(offset, offset + CHUNK - 1);
    if (error || !data) return null;

    const raw = data as unknown as Record<string, unknown>[];
    const omit = spec.omit ?? [];
    const rows = raw
      .filter((r) => r.deleted_at == null)
      .map((r) => {
        if (omit.length === 0) return r;
        const copy = { ...r };
        for (const col of omit) delete copy[col];
        return copy;
      });
    return { rows, next: raw.length < CHUNK ? null : offset + CHUNK };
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
