import "server-only";
import { z } from "zod";
import { FREE_SPACE_BYTES } from "@/lib/restore/limits";
import type { PendingRestore, RestoreLimits } from "@/lib/restore/types";
import { getMyUsage } from "@/server/queries/usage";
import { readOrThrow } from "@/server/read";
import { createSupabaseServerClient } from "@/server/supabase";

const pendingSchema = z.object({
  world_id: z.string(),
  name: z.string(),
  source: z.string(),
  loaded: z.record(z.string(), z.number()),
  step: z.number(),
  created_at: z.string(),
});

/** Mi restauración sin terminar, si hay una. */
export async function getPendingRestore(): Promise<PendingRestore | null> {
  const supabase = await createSupabaseServerClient();
  const data = await readOrThrow(supabase.rpc("my_world_restore"), "getPendingRestore");
  if (!data) return null;
  const { world_id: worldId, created_at: createdAt, ...rest } = pendingSchema.parse(data);
  return { worldId, createdAt, ...rest };
}

/** Qué acepta la base y cuánto espacio hay ocupado; `null` si no puede crear mundos. */
export async function getRestoreLimits(): Promise<RestoreLimits | null> {
  const supabase = await createSupabaseServerClient();
  const [schema, schemaVersion, usedBytes, usage] = await Promise.all([
    readOrThrow(supabase.rpc("restore_world_schema"), "getRestoreLimits"),
    readOrThrow(supabase.rpc("app_schema_version"), "getRestoreLimits"),
    readOrThrow(supabase.rpc("restore_space_used"), "getRestoreLimits"),
    getMyUsage(),
  ]);
  const parsed = z.record(z.string(), z.array(z.string())).safeParse(schema);
  if (!parsed.success || !schemaVersion) return null;
  // Lo que ya subió una restauración a medias es parte de lo que se va a subir: no se cuenta dos veces
  const uploaded = usage?.worlds.find((world) => world.state === "restoring")?.bytes ?? 0;
  const max = usage?.maxBytes ?? null;
  return {
    schema: parsed.data,
    schemaVersion,
    usedBytes: Math.max(0, (usedBytes ?? 0) - uploaded),
    totalBytes: max ?? FREE_SPACE_BYTES,
    own: max !== null,
  };
}
