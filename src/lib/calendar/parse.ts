import { z } from "zod";
import { type Calendar, moonColors, validateCalendar } from "@/engines/calendar";

// Lo que entra desde el editor y lo que vuelve de la base se valida con la misma forma. Las reglas de meses, semana y
// eras son las del motor; aquí están además los límites que la base también exige.

const MAX_DAY = 1_000_000_000_000;
const MAX_MOONS = 6;

const name = z.string().trim().min(1).max(60);
const dayNumber = z.int().min(-MAX_DAY).max(MAX_DAY);

export const calendarConfigSchema = z
  .object({
    months: z.array(z.object({ name: z.string(), days: z.number() })),
    weekdays: z.array(z.string()),
    weekStyle: z.enum(["continuous", "monthly"]),
    eras: z.array(z.object({ name: z.string(), abbr: z.string(), startYear: z.number() })),
    beforeEra: z.object({ name: z.string(), abbr: z.string() }).nullable(),
  })
  .superRefine((config, context) => {
    for (const message of validateCalendar(config)) {
      context.addIssue({ code: "custom", message });
    }
    if (config.beforeEra && config.eras.length === 0) {
      context.addIssue({ code: "custom", message: "La era anterior necesita al menos una era." });
    }
  });

const moonInputSchema = z.object({
  name,
  cycleDays: z.int().min(2).max(1000),
  offsetDays: dayNumber,
  color: z.enum(moonColors),
  secret: z.boolean(),
});

export const calendarInputSchema = z.object({
  name,
  epochDay: dayNumber,
  config: calendarConfigSchema,
  moons: z.array(moonInputSchema).max(MAX_MOONS),
});

// guid y no uuid: los ids fijos de los datos de ejemplo no cumplen los bits de versión
const calendarSchema = calendarInputSchema.extend({
  id: z.guid(),
  isDefault: z.boolean(),
  moons: z.array(moonInputSchema.extend({ id: z.guid() })).max(MAX_MOONS),
});

/** Los ids de los que existen pero no validan (no es lo mismo que borrados). */
export function invalidCalendarIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((one: unknown) => {
    const id = (one as { id?: unknown } | null)?.id;
    return typeof id === "string" && !calendarSchema.safeParse(one).success ? [id] : [];
  });
}

/** Lo que devuelve get_calendars; el que no valida se descarta. */
export function parseCalendars(raw: unknown): Calendar[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((one) => {
    const parsed = calendarSchema.safeParse(one);
    return parsed.success ? [parsed.data] : [];
  });
}
