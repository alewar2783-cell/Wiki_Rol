import "server-only";
import { z } from "zod";
import type { createSupabaseServerClient } from "@/server/supabase";

/**
 * La configuración de una propiedad o columna de fecha; null si el calendario no sirve. La base no
 * comprueba que el calendario sea del mundo: se mira aquí.
 */
export async function dateConfigFor(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  worldId: string,
  calendarId: string | undefined,
): Promise<{ calendar_id: string } | null> {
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
