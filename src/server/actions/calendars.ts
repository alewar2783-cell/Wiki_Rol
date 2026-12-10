"use server";

import { z } from "zod";
import { es } from "@/i18n/es";
import { calendarInputSchema } from "@/lib/calendar/parse";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";
import { createSupabaseServerClient } from "@/server/supabase";

// Guardar calendarios (F11a). Quién puede lo decide la base de datos (RLS, save_calendar y set_default_calendar); aquí se
// valida lo que se manda y se traducen sus errores.

export type CalendarOutcome = { ok: true; id?: string } | { ok: false; error: string };

const failure = (error: string): CalendarOutcome => ({ ok: false, error });

function dbFailure(code: string | undefined): CalendarOutcome {
  if (code === "42501") return failure(es.calendar.errors.onlyGm);
  if (code === "23503") return failure(es.calendar.errors.inUse);
  // save_calendar y set_default_calendar usan 22023 para «ese calendario no está»
  if (code === "22023") return failure(es.calendar.errors.notFound);
  if (code === "23514") return failure(es.calendar.errors.invalid);
  return failure(es.calendar.errors.generic);
}

const worldSlug = z.string().min(1).max(100);
const saveInput = calendarInputSchema.extend({ worldSlug, id: z.guid().nullable() });
const targetInput = z.object({ worldSlug, id: z.guid() });

/** El mundo en el que se va a escribir, o por qué no se puede. */
async function writableWorld(slug: string) {
  const world = await getWorldContext(slug);
  if (!world) return { error: es.calendar.errors.onlyGm };
  if (await getViewAs(world)) return { error: es.dice.errors.viewAs };
  return { world };
}

/** Crea (id nulo) o reemplaza un calendario con sus lunas. */
export async function saveCalendar(raw: z.input<typeof saveInput>): Promise<CalendarOutcome> {
  const parsed = saveInput.safeParse(raw);
  if (!parsed.success) return failure(es.calendar.errors.invalid);
  const { world, error } = await writableWorld(parsed.data.worldSlug);
  if (!world) return failure(error);

  const supabase = await createSupabaseServerClient();
  const { id, name, epochDay, config, moons } = parsed.data;
  const result = await supabase.rpc("save_calendar", {
    p_world_id: world.id,
    // los tipos generados no admiten nulo en un argumento sin valor por defecto, y la función sí
    p_id: id as unknown as string,
    p_name: name,
    p_epoch_day: epochDay,
    p_config: config,
    p_moons: moons,
  });
  return result.error ? dbFailure(result.error.code) : { ok: true, id: result.data };
}

export async function deleteCalendar(raw: z.input<typeof targetInput>): Promise<CalendarOutcome> {
  const parsed = targetInput.safeParse(raw);
  if (!parsed.success) return failure(es.calendar.errors.invalid);
  const { world, error } = await writableWorld(parsed.data.worldSlug);
  if (!world) return failure(error);

  const supabase = await createSupabaseServerClient();
  const result = await supabase
    .from("calendars")
    .delete()
    .eq("id", parsed.data.id)
    .eq("world_id", world.id)
    .select("id");
  if (result.error) return dbFailure(result.error.code);
  // las reglas no dan error al borrar lo que no se puede: simplemente no borran nada
  if (result.data.length === 0) {
    return failure(world.myRole === "gm" ? es.calendar.errors.notFound : es.calendar.errors.onlyGm);
  }
  return { ok: true };
}

export async function setDefaultCalendar(
  raw: z.input<typeof targetInput>,
): Promise<CalendarOutcome> {
  const parsed = targetInput.safeParse(raw);
  if (!parsed.success) return failure(es.calendar.errors.invalid);
  const { world, error } = await writableWorld(parsed.data.worldSlug);
  if (!world) return failure(error);
  const supabase = await createSupabaseServerClient();
  // set_default_calendar solo recibe el id: que sea de este mundo se comprueba acá
  const found = await supabase
    .from("calendars")
    .select("id")
    .eq("id", parsed.data.id)
    .eq("world_id", world.id)
    .maybeSingle();
  if (found.error) return dbFailure(found.error.code);
  if (!found.data) return failure(es.calendar.errors.notFound);
  const result = await supabase.rpc("set_default_calendar", { p_id: parsed.data.id });
  return result.error ? dbFailure(result.error.code) : { ok: true };
}
