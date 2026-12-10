import "server-only";
import { cache } from "react";
import type { Calendar } from "@/engines/calendar";
import { parseCalendars } from "@/lib/calendar/parse";
import { createSupabaseServerClient } from "@/server/supabase";

/**
 * Los calendarios del mundo, con el predeterminado primero. Va por función (y no por consulta directa) para que «Ver
 * como…» tampoco reciba lunas secretas.
 */
export const getCalendars = cache(
  async (worldId: string, viewAs?: string | null): Promise<Calendar[]> => {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase.rpc("get_calendars", {
      p_world_id: worldId,
      ...(viewAs ? { p_as_participation: viewAs } : {}),
    });
    return parseCalendars(data);
  },
);
