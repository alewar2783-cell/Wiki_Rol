import "server-only";
import { cache } from "react";
import type { Calendar } from "@/engines/calendar";
import { parseCalendars } from "@/lib/calendar/parse";
import { createSupabaseServerClient } from "@/server/supabase";

/**
 * Los calendarios del mundo, con el predeterminado primero. Va por función (y no por consulta directa) para que «Ver
 * como…» tampoco reciba lunas secretas. Devuelve null si la lectura falla: no es lo mismo que no tener ninguno.
 */
export const getCalendars = cache(
  async (worldId: string, viewAs?: string | null): Promise<Calendar[] | null> => {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("get_calendars", {
      p_world_id: worldId,
      ...(viewAs ? { p_as_participation: viewAs } : {}),
    });
    if (error) {
      console.error("get_calendars", error.code, error.message);
      return null;
    }
    return parseCalendars(data);
  },
);
