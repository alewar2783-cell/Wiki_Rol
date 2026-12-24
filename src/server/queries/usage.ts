import "server-only";
import { cache } from "react";
import { z } from "zod";
import type { AppUsage, Leftovers, MyUsage } from "@/lib/usage";
import { readOrThrow } from "@/server/read";
import { createSupabaseServerClient } from "@/server/supabase";

const mine = z.object({
  can_create: z.boolean(),
  max_worlds: z.number().nullable(),
  max_bytes: z.number().nullable(),
  bytes: z.number(),
  worlds: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      bytes: z.number(),
      state: z.enum(["active", "trash", "restoring"]),
    }),
  ),
});

/** Lo que usa quien tiene la sesión; `null` si no crea mundos ni tiene ninguno (un jugador no recibe ningún número). */
export const getMyUsage = cache(async (): Promise<MyUsage | null> => {
  const supabase = await createSupabaseServerClient();
  const data = await readOrThrow(supabase.rpc("my_world_usage"), "getMyUsage");
  if (!data) return null;
  const row = mine.parse(data);
  return {
    canCreate: row.can_create,
    maxWorlds: row.max_worlds,
    maxBytes: row.max_bytes,
    bytes: row.bytes,
    worlds: row.worlds,
  };
});

const leftovers = z.object({ files: z.number(), bytes: z.number() });

/** Los archivos de mundos borrados que quien tiene la sesión puede limpiar; `null` si no hay. */
export async function getLeftovers(): Promise<Leftovers | null> {
  const supabase = await createSupabaseServerClient();
  const data = await readOrThrow(supabase.rpc("leftover_usage"), "getLeftovers");
  return data ? leftovers.parse(data) : null;
}

const everyone = z.object({
  files_bytes: z.number(),
  db_bytes: z.number(),
  people: z.array(
    z.object({
      id: z.string().nullable(),
      email: z.string().nullable(),
      role: z.enum(["admin", "guest", "removed"]),
      me: z.boolean(),
      max_worlds: z.number().nullable(),
      max_bytes: z.number().nullable(),
      worlds: z.number(),
      bytes: z.number(),
      last_seen: z.string().nullable(),
      absent: z.boolean(),
    }),
  ),
});

/** Lo que usan todos, solo para el administrador; `null` para el resto. */
export async function getAppUsage(): Promise<AppUsage | null> {
  const supabase = await createSupabaseServerClient();
  const data = await readOrThrow(supabase.rpc("app_usage"), "getAppUsage");
  if (!data) return null;
  const all = everyone.parse(data);
  return {
    filesBytes: all.files_bytes,
    dbBytes: all.db_bytes,
    people: all.people.map((one) => ({
      id: one.id,
      email: one.email ?? "",
      role: one.role,
      me: one.me,
      maxWorlds: one.max_worlds,
      maxBytes: one.max_bytes,
      worlds: one.worlds,
      bytes: one.bytes,
      lastSeen: one.last_seen,
      absent: one.absent,
    })),
  };
}
