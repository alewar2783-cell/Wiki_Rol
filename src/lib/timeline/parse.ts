import { z } from "zod";
import {
  type CampaignScope,
  type Lane,
  laneColors,
  type PageTimelineEvent,
  type Timeline,
  type TimelineEvent,
  type TimelineInfo,
} from "./types";

// Lo que entra desde los formularios y lo que vuelve de la base. Los límites son los mismos que exige la base.

const MAX_DAY = 1_000_000_000_000;

export const eventVisibility = z.enum(["gm", "all", "custom"]);
// guid y no uuid: los ids fijos de los datos de ejemplo no cumplen los bits de versión
const id = z.guid();
export const dayInput = z.int().min(-MAX_DAY).max(MAX_DAY);
const precision = z.enum(["year", "month", "day"]);

export const timelineInputSchema = z.object({
  calendarId: id,
  name: z.string().trim().min(1).max(80),
  description: z.string().max(500),
  visibility: eventVisibility,
  visibleTo: z.array(id).max(50),
});

export const laneInputSchema = z.object({
  timelineId: id,
  name: z.string().trim().min(1).max(60),
  color: z.enum(laneColors),
});

/** El fin anterior al inicio lleva `path: ["endDay"]`, para poder decirlo con su propio mensaje. */
export const eventInputSchema = z
  .object({
    timelineId: id,
    laneId: id.nullable(),
    title: z.string().trim().min(1).max(120),
    summary: z.string().max(500),
    // sin mandarlo, el enlace queda como estaba (el GM no recibe el de una página en la papelera)
    pageId: id.nullable().optional(),
    startDay: dayInput,
    endDay: dayInput.nullable(),
    precision,
    expansionId: id.nullable(),
    visibility: eventVisibility,
    visibleTo: z.array(id).max(50),
    // sin mandarlo, la partida queda como estaba; nulo = historia común
    playthroughId: id.nullable().optional(),
  })
  .refine((event) => event.endDay === null || event.endDay >= event.startDay, { path: ["endDay"] });

const timelineSchema = z.object({
  id,
  name: z.string(),
  description: z.string(),
  calendarId: id,
  position: z.string(),
  visibility: eventVisibility.optional(),
  visibleTo: z.array(id).optional(),
});

const laneSchema = z.object({
  id,
  name: z.string(),
  color: z.enum(laneColors),
  position: z.string(),
});

// primero la oculta: aunque viniera con id o título, no se conservan
const pageSchema = z.union([
  z.object({ hidden: z.literal(true) }),
  z.object({ id, title: z.string(), icon: z.string().nullable() }),
]);

const eventSchema = z.object({
  id,
  laneId: id.nullable(),
  title: z.string(),
  summary: z.string(),
  startDay: dayInput,
  endDay: dayInput.nullable(),
  precision,
  page: pageSchema.nullable(),
  // un evento anterior a las partidas no trae estos campos: es historia común
  playthroughId: id.nullish().transform((value) => value ?? null),
  playthroughName: z
    .string()
    .nullish()
    .transform((value) => value ?? null),
  copyGroup: id.nullish(),
  visibility: eventVisibility.optional(),
  visibleTo: z.array(id).optional(),
  expansionId: id.nullable().optional(),
});

const campaignSchema = z.object({
  id,
  name: z.string(),
  startDay: dayInput.nullable(),
  playthroughs: z.array(z.object({ id, name: z.string(), currentDay: dayInput.nullable() })),
});

const pageEventSchema = z.object({
  id,
  timelineId: id,
  calendarId: id,
  title: z.string(),
  summary: z.string(),
  startDay: dayInput,
  endDay: dayInput.nullable(),
  precision,
  playthroughId: id,
  playthroughName: z.string(),
});

function valid<T>(schema: z.ZodType<T>, raw: unknown): T[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((one) => {
    const parsed = schema.safeParse(one);
    return parsed.success ? [parsed.data] : [];
  });
}

/** Lo que devuelve list_timelines; lo que no valida se descarta. */
export function parseTimelines(raw: unknown): TimelineInfo[] {
  return valid<TimelineInfo>(timelineSchema, raw);
}

/** Lo que devuelve get_timeline: null sin una línea válida; los carriles y eventos que no validan se descartan. */
export function parseTimeline(raw: unknown): Timeline | null {
  const body = (raw ?? {}) as {
    timeline?: unknown;
    lanes?: unknown;
    events?: unknown;
    campaigns?: unknown;
  };
  const timeline = timelineSchema.safeParse(body.timeline);
  if (!timeline.success) return null;
  return {
    timeline: timeline.data,
    lanes: valid<Lane>(laneSchema, body.lanes),
    events: valid<TimelineEvent>(eventSchema, body.events),
    campaigns: valid<CampaignScope>(campaignSchema, body.campaigns),
  };
}

/** Lo que devuelve get_page_playthrough_events; lo que no valida se descarta. */
export function parsePageEvents(raw: unknown): PageTimelineEvent[] {
  return valid<PageTimelineEvent>(pageEventSchema, raw);
}
