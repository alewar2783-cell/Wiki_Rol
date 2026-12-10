import "server-only";
import { cache } from "react";
import type { Calendar } from "@/engines/calendar";
import { invalidCalendarIds, parseCalendars } from "@/lib/calendar/parse";
import type { PropertyConfig } from "@/lib/infobox/schema";
import { createSupabaseServerClient } from "@/server/supabase";

const readCalendars = cache(async (worldId: string, viewAs?: string | null) => {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("get_calendars", {
    p_world_id: worldId,
    ...(viewAs ? { p_as_participation: viewAs } : {}),
  });
  if (error) {
    console.error("get_calendars", error.code, error.message);
    return null;
  }
  return { calendars: parseCalendars(data), invalid: invalidCalendarIds(data) };
});

/**
 * Los calendarios del mundo, con el predeterminado primero. Va por función (y no por consulta directa) para que «Ver
 * como…» tampoco reciba lunas secretas. Devuelve null si la lectura falla: no es lo mismo que no tener ninguno.
 */
export async function getCalendars(
  worldId: string,
  viewAs?: string | null,
): Promise<Calendar[] | null> {
  return (await readCalendars(worldId, viewAs))?.calendars ?? null;
}

/** El calendario de una fecha: null si fue borrado, undefined si no se pudo leer o no valida. */
export type CalendarFinder = (id: unknown) => Calendar | null | undefined;

/** `worldId` null: no se supo de qué mundo es, así que no hay ninguno disponible. */
export async function getCalendarFinder(
  worldId: string | null,
  viewAs?: string | null,
): Promise<CalendarFinder> {
  const read = worldId ? await readCalendars(worldId, viewAs) : null;
  return (id) => {
    if (!read || read.invalid.includes(String(id))) return undefined;
    return read.calendars.find((one) => one.id === id) ?? null;
  };
}

/** Los campos de calendario de una propiedad o columna. */
export function calendarFields(
  type: unknown,
  config: unknown,
  find: CalendarFinder,
): { calendar: Calendar | null; calendarError?: boolean } {
  if (type !== "date") return { calendar: null };
  const calendar = find(((config ?? {}) as PropertyConfig).calendar_id);
  return calendar === undefined ? { calendar: null, calendarError: true } : { calendar };
}
