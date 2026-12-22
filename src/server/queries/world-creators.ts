import "server-only";
import { readOrThrow } from "@/server/read";
import { createSupabaseServerClient } from "@/server/supabase";

/** Si quien tiene la sesión puede crear mundos (lo decide la base: administrador o email habilitado). */
export async function canCreateWorlds(): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  return (await readOrThrow(supabase.rpc("can_create_worlds"), "canCreateWorlds")) === true;
}

export type WorldCreator = { id: string; email: string };

/** Los invitados a crear mundos, solo para el administrador; null para el resto. */
export async function listWorldCreators(): Promise<WorldCreator[] | null> {
  const supabase = await createSupabaseServerClient();
  // RLS no le deja leer nada a quien no administra; al administrador siempre le llega al menos su propia fila
  const rows = await readOrThrow(
    supabase.from("world_creators").select("id, email, is_admin").order("created_at"),
    "listWorldCreators",
  );
  if (!rows?.some((row) => row.is_admin)) return null;
  return rows.flatMap((row) =>
    row.email && !row.is_admin ? [{ id: row.id, email: row.email }] : [],
  );
}
