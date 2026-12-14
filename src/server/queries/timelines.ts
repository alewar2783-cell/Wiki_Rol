import "server-only";
import { z } from "zod";
import { parseTimeline, parseTimelines } from "@/lib/timeline/parse";
import type { Timeline, TimelineInfo } from "@/lib/timeline/types";
import { createSupabaseServerClient } from "@/server/supabase";

// Lectura de líneas de tiempo (F11b). Solo por función: los jugadores no leen las tablas, así no reciben el id de una
// página oculta.

/** Las líneas que ve quien mira. Devuelve null si la lectura falla: no es lo mismo que no tener ninguna. */
export async function listTimelines(
  worldId: string,
  viewAs?: string | null,
): Promise<TimelineInfo[] | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("list_timelines", {
    p_world_id: worldId,
    ...(viewAs ? { p_as_participation: viewAs } : {}),
  });
  if (error) {
    console.error("list_timelines", error.code, error.message);
    return null;
  }
  return parseTimelines(data);
}

/** Una línea con sus carriles y eventos, o null si no existe, no se ve o no se pudo leer. */
export async function getTimeline(id: string, viewAs?: string | null): Promise<Timeline | null> {
  if (!z.guid().safeParse(id).success) return null;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("get_timeline", {
    p_timeline_id: id,
    ...(viewAs ? { p_as_participation: viewAs } : {}),
  });
  if (error) {
    console.error("get_timeline", error.code, error.message);
    return null;
  }
  return parseTimeline(data);
}
