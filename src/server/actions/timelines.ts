"use server";

import { generateKeyBetween, generateNKeysBetween } from "fractional-indexing";
import { z } from "zod";
import { es } from "@/i18n/es";
import {
  dayInput,
  eventInputSchema,
  eventVisibility,
  laneInputSchema,
  timelineInputSchema,
} from "@/lib/timeline/parse";
import type { CampaignScope, Lane, TimelineInfo } from "@/lib/timeline/types";
import type { Calendar } from "@/engines/calendar";
import type { AudienceGroups } from "@/lib/visibility";
import { getCalendars } from "@/server/queries/calendars";
import { type ExpansionOption, getExpansions } from "@/server/queries/expansions";
import { getAudienceOptions } from "@/server/queries/pages";
import { getTimeline, listTimelines } from "@/server/queries/timelines";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";
import { createSupabaseServerClient } from "@/server/supabase";

// Guardar líneas de tiempo, carriles y eventos (F11b). Quién puede lo decide la base (RLS); acá se valida lo que se
// manda, se comprueba que cada id sea de este mundo y se traducen sus errores.

export type TimelineOutcome = { ok: true; id?: string } | { ok: false; error: string };

type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;
type DbError = { code?: string; message?: string };
type Written = { data: { id: string }[] | null; error: DbError | null };
type Owned =
  | "calendars"
  | "timelines"
  | "timeline_lanes"
  | "timeline_events"
  | "pages"
  | "expansions"
  | "campaigns"
  | "playthroughs";

/** Cuántos ids van en cada consulta: viajan en la dirección, que tiene un largo máximo. */
const CHUNK = 100;

const failure = (error: string): TimelineOutcome => ({ ok: false, error });
const invalid = () => failure(es.timeline.errors.invalid);
const notFound = () => failure(es.timeline.errors.notFound);

function dbFailure({ code, message }: DbError): TimelineOutcome {
  const errors = es.timeline.errors;
  if (code === "42501") return failure(errors.onlyGm);
  if (code === "23503") return failure(errors.missing);
  if (code === "22023") return invalid(); // las funciones de partidas piden datos válidos
  if (code === "23514") {
    // los disparadores de límites hablan en español: el mensaje dice cuál fue
    if (message?.includes("máximo")) {
      if (message.includes("eventos")) return failure(errors.eventLimit);
      if (message.includes("carriles")) return failure(errors.laneLimit);
      return failure(errors.timelineLimit);
    }
    return invalid();
  }
  return failure(errors.generic);
}

/** Las reglas no dan error al escribir lo que no se puede: simplemente no cambian ninguna fila. */
function settle(result: Written, id?: string): TimelineOutcome {
  if (result.error) return dbFailure(result.error);
  if (!result.data?.length) return notFound();
  return id ? { ok: true, id } : { ok: true };
}

/** Escribe en el mundo, si quien lo pide puede; si no, dice por qué. */
async function inWorld(
  slug: string,
  write: (supabase: Supabase, worldId: string) => Promise<TimelineOutcome>,
): Promise<TimelineOutcome> {
  const world = await getWorldContext(slug);
  if (!world) return failure(es.timeline.errors.onlyGm);
  if (await getViewAs(world)) return failure(es.dice.errors.viewAs);
  if (world.myRole !== "gm") return failure(es.timeline.errors.onlyGm);
  return write(await createSupabaseServerClient(), world.id);
}

/** Lo que haya que decir si alguno de los ids (los nulos se saltan) no es de este mundo; si no, null. */
async function missingIn(
  supabase: Supabase,
  worldId: string,
  wanted: [Owned, string | null][],
): Promise<TimelineOutcome | null> {
  for (const [table, id] of wanted) {
    if (!id) continue;
    const found = await supabase
      .from(table)
      .select("id")
      .eq("id", id)
      .eq("world_id", worldId)
      .maybeSingle();
    if (found.error) return dbFailure(found.error);
    if (!found.data) return notFound();
  }
  return null;
}

const worldSlug = z.string().min(1).max(100);
const rowId = z.guid().nullable();
const targetInput = z.object({ worldSlug, id: z.guid() });
const moveInput = targetInput.extend({ direction: z.enum(["up", "down"]) });

async function remove(
  table: "timelines" | "timeline_lanes" | "timeline_events",
  raw: z.input<typeof targetInput>,
): Promise<TimelineOutcome> {
  const parsed = targetInput.safeParse(raw);
  if (!parsed.success) return invalid();
  return inWorld(parsed.data.worldSlug, async (supabase, worldId) =>
    settle(
      await supabase
        .from(table)
        .delete()
        .eq("id", parsed.data.id)
        .eq("world_id", worldId)
        .select("id"),
    ),
  );
}

// --- Formulario desde una página -------------------------------------------------------------------

/** Lo que el formulario de un evento necesita saber del mundo. */
export type EventEditor = {
  timelines: TimelineInfo[];
  calendars: Calendar[];
  /** Los carriles de cada línea, por id de línea. */
  lanes: Record<string, Lane[]>;
  groups: AudienceGroups;
  expansions: ExpansionOption[];
  /** Campañas con su inicio y partidas con su «hoy»; se leen por get_timeline (la tabla no los entrega). */
  campaigns: CampaignScope[];
};

/** Se lee recién cuando el GM toca «Agregar a la línea de tiempo» en una página. */
export async function loadEventEditor(
  slug: string,
): Promise<{ ok: true; data: EventEditor } | { ok: false; error: string }> {
  const parsed = worldSlug.safeParse(slug);
  const world = parsed.success ? await getWorldContext(parsed.data) : null;
  if (!world) return { ok: false, error: es.timeline.errors.onlyGm };
  if (await getViewAs(world)) return { ok: false, error: es.dice.errors.viewAs };
  if (world.myRole !== "gm") return { ok: false, error: es.timeline.errors.onlyGm };
  const supabase = await createSupabaseServerClient();
  const [timelines, calendars, rows, groups, expansions] = await Promise.all([
    listTimelines(world.id),
    getCalendars(world.id),
    // el GM sí lee la tabla: una sola consulta para los carriles de todas las líneas
    supabase
      .from("timeline_lanes")
      .select("id, timeline_id, name, color, position")
      .eq("world_id", world.id)
      .order("position")
      .order("name")
      .order("id"),
    getAudienceOptions(world.id),
    getExpansions(world.id),
  ]);
  if (!timelines || !calendars || rows.error) {
    return { ok: false, error: es.timeline.screen.loadError };
  }
  // start_day y current_day no se leen de las tablas: viajan en get_timeline, de cualquier línea (sin líneas no
  // hay dónde agregar un evento, así que tampoco hace falta saberlo)
  const first = timelines[0];
  const scope = first ? await getTimeline(first.id) : null;
  if (first && !scope) return { ok: false, error: es.timeline.screen.loadError };
  const campaigns = scope?.campaigns ?? [];
  const lanes: EventEditor["lanes"] = {};
  for (const { timeline_id, color, ...lane } of rows.data) {
    (lanes[timeline_id] ??= []).push({ ...lane, color: color as Lane["color"] });
  }
  return { ok: true, data: { timelines, calendars, lanes, groups, expansions, campaigns } };
}

/** Los calendarios para crear una línea desde la lista: se leen recién cuando el GM abre ese menú. */
export async function loadCalendarOptions(
  slug: string,
): Promise<{ ok: true; calendars: { id: string; name: string }[] } | { ok: false; error: string }> {
  const parsed = worldSlug.safeParse(slug);
  const world = parsed.success ? await getWorldContext(parsed.data) : null;
  if (!world || world.myRole !== "gm") return { ok: false, error: es.timeline.errors.onlyGm };
  if (await getViewAs(world)) return { ok: false, error: es.dice.errors.viewAs };
  const calendars = await getCalendars(world.id);
  if (!calendars) return { ok: false, error: es.timeline.screen.loadError };
  return { ok: true, calendars: calendars.map(({ id, name }) => ({ id, name })) };
}

// --- Líneas ----------------------------------------------------------------------------------------

const saveTimelineInput = timelineInputSchema.extend({ worldSlug, id: rowId });

/** Crea (id nulo, al final) o cambia una línea de tiempo. */
export async function saveTimeline(
  raw: z.input<typeof saveTimelineInput>,
): Promise<TimelineOutcome> {
  const parsed = saveTimelineInput.safeParse(raw);
  if (!parsed.success) return invalid();
  const { id, calendarId, name, description, visibility, visibleTo } = parsed.data;
  const values = {
    calendar_id: calendarId,
    name,
    description,
    visibility,
    visible_to: visibleTo,
  };
  return inWorld(parsed.data.worldSlug, async (supabase, worldId) => {
    const missing = await missingIn(supabase, worldId, [["calendars", calendarId]]);
    if (missing) return missing;
    if (id) {
      return settle(
        await supabase
          .from("timelines")
          .update(values)
          .eq("id", id)
          .eq("world_id", worldId)
          .select("id"),
        id,
      );
    }
    const siblings = await supabase
      .from("timelines")
      .select("position")
      .eq("world_id", worldId)
      .order("position", { ascending: false });
    if (siblings.error) return dbFailure(siblings.error);
    const newId = crypto.randomUUID();
    const { error } = await supabase.from("timelines").insert({
      ...values,
      id: newId,
      world_id: worldId,
      position: generateKeyBetween(siblings.data?.[0]?.position ?? null, null),
    });
    return error ? dbFailure(error) : { ok: true, id: newId };
  });
}

/** Borra una línea con sus carriles y eventos. */
export async function deleteTimeline(raw: z.input<typeof targetInput>): Promise<TimelineOutcome> {
  return remove("timelines", raw);
}

// --- Carriles --------------------------------------------------------------------------------------

const saveLaneInput = laneInputSchema.extend({ worldSlug, id: rowId });

/** Crea (id nulo, al final) o cambia un carril. No cambia de línea. */
export async function saveLane(raw: z.input<typeof saveLaneInput>): Promise<TimelineOutcome> {
  const parsed = saveLaneInput.safeParse(raw);
  if (!parsed.success) return invalid();
  const { id, timelineId, name, color } = parsed.data;
  return inWorld(parsed.data.worldSlug, async (supabase, worldId) => {
    const missing = await missingIn(supabase, worldId, [["timelines", timelineId]]);
    if (missing) return missing;
    if (id) {
      return settle(
        await supabase
          .from("timeline_lanes")
          .update({ name, color })
          .eq("id", id)
          .eq("world_id", worldId)
          .eq("timeline_id", timelineId)
          .select("id"),
        id,
      );
    }
    const siblings = await supabase
      .from("timeline_lanes")
      .select("position")
      .eq("timeline_id", timelineId)
      .eq("world_id", worldId)
      .order("position", { ascending: false });
    if (siblings.error) return dbFailure(siblings.error);
    const newId = crypto.randomUUID();
    const { error } = await supabase.from("timeline_lanes").insert({
      id: newId,
      world_id: worldId,
      timeline_id: timelineId,
      name,
      color,
      position: generateKeyBetween(siblings.data?.[0]?.position ?? null, null),
    });
    return error ? dbFailure(error) : { ok: true, id: newId };
  });
}

/** Borra un carril; sus eventos quedan sin carril. */
export async function deleteLane(raw: z.input<typeof targetInput>): Promise<TimelineOutcome> {
  return remove("timeline_lanes", raw);
}

// --- Orden de líneas y carriles --------------------------------------------------------------------

type Sibling = { id: string; position: string };

/**
 * Las claves a cambiar para mover `id` un lugar: normalmente una sola, entre sus nuevos vecinos; si hay claves
 * repetidas (no queda lugar entre ellas), se renumeran todas. En el borde, ninguna. Null si `id` no está.
 */
function moved(list: Sibling[], id: string, direction: "up" | "down"): Sibling[] | null {
  const at = list.findIndex((one) => one.id === id);
  const item = list[at];
  if (!item) return null;
  const to = direction === "up" ? at - 1 : at + 1;
  if (to < 0 || to >= list.length) return [];
  const next = list.filter((one) => one !== item);
  next.splice(to, 0, item);
  try {
    const before = next[to - 1]?.position ?? null;
    return [{ id, position: generateKeyBetween(before, next[to + 1]?.position ?? null) }];
  } catch {
    const keys = generateNKeysBetween(null, null, next.length);
    return next.map((one, index) => ({ id: one.id, position: keys[index]! }));
  }
}

async function reorder(
  supabase: Supabase,
  worldId: string,
  table: "timelines" | "timeline_lanes",
  list: Sibling[],
  id: string,
  direction: "up" | "down",
): Promise<TimelineOutcome> {
  const changes = moved(list, id, direction);
  if (!changes) return notFound();
  for (const change of changes) {
    const result = settle(
      await supabase
        .from(table)
        .update({ position: change.position })
        .eq("id", change.id)
        .eq("world_id", worldId)
        .select("id"),
    );
    if (!result.ok) return result;
  }
  return { ok: true };
}

/** Sube o baja una línea un lugar. */
export async function moveTimeline(raw: z.input<typeof moveInput>): Promise<TimelineOutcome> {
  const parsed = moveInput.safeParse(raw);
  if (!parsed.success) return invalid();
  const { id, direction } = parsed.data;
  return inWorld(parsed.data.worldSlug, async (supabase, worldId) => {
    // el mismo orden que usa list_timelines
    const siblings = await supabase
      .from("timelines")
      .select("id, position")
      .eq("world_id", worldId)
      .order("position")
      .order("name")
      .order("id");
    if (siblings.error) return dbFailure(siblings.error);
    return reorder(supabase, worldId, "timelines", siblings.data ?? [], id, direction);
  });
}

/** Sube o baja un carril un lugar. */
export async function moveLane(raw: z.input<typeof moveInput>): Promise<TimelineOutcome> {
  const parsed = moveInput.safeParse(raw);
  if (!parsed.success) return invalid();
  const { id, direction } = parsed.data;
  return inWorld(parsed.data.worldSlug, async (supabase, worldId) => {
    const lane = await supabase
      .from("timeline_lanes")
      .select("timeline_id")
      .eq("id", id)
      .eq("world_id", worldId)
      .maybeSingle();
    if (lane.error) return dbFailure(lane.error);
    if (!lane.data) return notFound();
    const siblings = await supabase
      .from("timeline_lanes")
      .select("id, position")
      .eq("timeline_id", lane.data.timeline_id)
      .eq("world_id", worldId)
      .order("position")
      .order("name")
      .order("id");
    if (siblings.error) return dbFailure(siblings.error);
    return reorder(supabase, worldId, "timeline_lanes", siblings.data ?? [], id, direction);
  });
}

// --- Eventos ---------------------------------------------------------------------------------------

const saveEventInput = z.intersection(z.object({ worldSlug, id: rowId }), eventInputSchema);

/** Crea (id nulo) o reemplaza un evento. No cambia de línea. */
export async function saveEvent(raw: z.input<typeof saveEventInput>): Promise<TimelineOutcome> {
  const parsed = saveEventInput.safeParse(raw);
  if (!parsed.success) {
    const backwards = parsed.error.issues.some(
      (issue) => issue.code === "custom" && issue.path[0] === "endDay",
    );
    return backwards ? failure(es.timeline.errors.endBeforeStart) : invalid();
  }
  const event = parsed.data;
  const { id, timelineId } = event;
  const values = {
    ...(event.playthroughId !== undefined && { playthrough_id: event.playthroughId }),
    lane_id: event.laneId,
    title: event.title,
    summary: event.summary,
    ...(event.pageId !== undefined && { page_id: event.pageId }),
    start_day: event.startDay,
    end_day: event.endDay,
    precision: event.precision,
    expansion_id: event.expansionId,
    visibility: event.visibility,
    visible_to: event.visibleTo,
  };
  return inWorld(event.worldSlug, async (supabase, worldId) => {
    const missing = await missingIn(supabase, worldId, [
      ["timelines", timelineId],
      ["timeline_lanes", event.laneId],
      ["pages", event.pageId ?? null],
      ["expansions", event.expansionId],
      ["playthroughs", event.playthroughId ?? null],
    ]);
    if (missing) return missing;
    if (id) {
      return settle(
        await supabase
          .from("timeline_events")
          .update(values)
          .eq("id", id)
          .eq("world_id", worldId)
          .eq("timeline_id", timelineId)
          .select("id"),
        id,
      );
    }
    const newId = crypto.randomUUID();
    const { error } = await supabase
      .from("timeline_events")
      .insert({ ...values, id: newId, world_id: worldId, timeline_id: timelineId });
    return error ? dbFailure(error) : { ok: true, id: newId };
  });
}

export async function deleteEvent(raw: z.input<typeof targetInput>): Promise<TimelineOutcome> {
  return remove("timeline_events", raw);
}

const visibilityInput = z.object({
  worldSlug,
  ids: z.array(z.guid()).min(1).max(2000),
  visibility: eventVisibility,
  visibleTo: z.array(z.guid()).max(50),
});

/** Cambia «quién lo ve» de varios eventos. Si alguno no es de este mundo, no cambia ninguno. */
export async function setEventsVisibility(
  raw: z.input<typeof visibilityInput>,
): Promise<TimelineOutcome> {
  const parsed = visibilityInput.safeParse(raw);
  if (!parsed.success) return invalid();
  const { visibility, visibleTo } = parsed.data;
  const ids = [...new Set(parsed.data.ids)];
  const chunks = Array.from({ length: Math.ceil(ids.length / CHUNK) }, (_, index) =>
    ids.slice(index * CHUNK, (index + 1) * CHUNK),
  );
  return inWorld(parsed.data.worldSlug, async (supabase, worldId) => {
    for (const chunk of chunks) {
      const found = await supabase
        .from("timeline_events")
        .select("id")
        .eq("world_id", worldId)
        .in("id", chunk);
      if (found.error) return dbFailure(found.error);
      if (found.data?.length !== chunk.length) return notFound();
    }
    for (const chunk of chunks) {
      const result = settle(
        await supabase
          .from("timeline_events")
          .update({ visibility, visible_to: visibleTo })
          .eq("world_id", worldId)
          .in("id", chunk)
          .select("id"),
      );
      if (!result.ok) return result;
    }
    return { ok: true };
  });
}

// --- Partidas (F11c) -------------------------------------------------------------------------------

const dayOrNull = dayInput.nullable();
const campaignStartInput = z.object({ worldSlug, campaignId: z.guid(), day: dayOrNull });
const todayInput = z.object({ worldSlug, playthroughId: z.guid(), day: dayOrNull });

type Rpc = (supabase: Supabase) => PromiseLike<{ data: unknown; error: DbError | null }>;

async function viaRpc(
  slug: string,
  wanted: (worldId: string) => [Owned, string][],
  call: Rpc,
): Promise<TimelineOutcome> {
  return inWorld(slug, async (supabase, worldId) => {
    const missing = await missingIn(supabase, worldId, wanted(worldId));
    if (missing) return missing;
    const { error } = await call(supabase);
    return error ? dbFailure(error) : { ok: true };
  });
}

/** Marca (o con día nulo, quita) el día en que empieza una campaña. */
export async function setCampaignStart(
  raw: z.input<typeof campaignStartInput>,
): Promise<TimelineOutcome> {
  const parsed = campaignStartInput.safeParse(raw);
  if (!parsed.success) return invalid();
  const { worldSlug: slug, campaignId, day } = parsed.data;
  return viaRpc(
    slug,
    () => [["campaigns", campaignId]],
    (supabase) =>
      supabase.rpc("set_campaign_start", { p_campaign_id: campaignId, p_day: day as number }),
  );
}

/** Mueve (o con día nulo, quita) el «hoy» de una partida. */
export async function setPlaythroughToday(
  raw: z.input<typeof todayInput>,
): Promise<TimelineOutcome> {
  const parsed = todayInput.safeParse(raw);
  if (!parsed.success) return invalid();
  const { worldSlug: slug, playthroughId, day } = parsed.data;
  return viaRpc(
    slug,
    () => [["playthroughs", playthroughId]],
    (supabase) =>
      supabase.rpc("set_playthrough_today", {
        p_playthrough_id: playthroughId,
        p_day: day as number,
      }),
  );
}

const playthroughIds = (min: number) =>
  z
    .array(z.guid())
    .min(min)
    .max(20)
    .refine((ids) => new Set(ids).size === ids.length);

const copyInput = z.object({ worldSlug, id: z.guid(), playthroughIds: playthroughIds(1) });

/** Los ids de partidas que no son de este mundo (una sola consulta); null si todos lo son. */
async function playthroughsMissing(
  supabase: Supabase,
  worldId: string,
  ids: string[],
): Promise<TimelineOutcome | null> {
  const found = await supabase
    .from("playthroughs")
    .select("id")
    .eq("world_id", worldId)
    .in("id", ids);
  if (found.error) return dbFailure(found.error);
  return found.data?.length === ids.length ? null : notFound();
}

/** Copia un evento a otras partidas: todo o nada, el original y las copias quedan en un mismo grupo. */
export async function copyEvent(raw: z.input<typeof copyInput>): Promise<TimelineOutcome> {
  const parsed = copyInput.safeParse(raw);
  if (!parsed.success) return invalid();
  const { id, playthroughIds: ids } = parsed.data;
  return inWorld(parsed.data.worldSlug, async (supabase, worldId) => {
    const missing =
      (await missingIn(supabase, worldId, [["timeline_events", id]])) ??
      (await playthroughsMissing(supabase, worldId, ids));
    if (missing) return missing;
    const { error } = await supabase.rpc("copy_event_to_playthroughs", {
      p_event_id: id,
      p_playthrough_ids: ids,
    });
    return error ? dbFailure(error) : { ok: true };
  });
}

const saveInPlaythroughsInput = z.intersection(
  z.object({ worldSlug, playthroughIds: playthroughIds(2) }),
  eventInputSchema,
);

/** Crea un evento en varias partidas a la vez (2 a 20): todo o nada. */
export async function saveEventInPlaythroughs(
  raw: z.input<typeof saveInPlaythroughsInput>,
): Promise<TimelineOutcome> {
  const parsed = saveInPlaythroughsInput.safeParse(raw);
  if (!parsed.success) {
    const backwards = parsed.error.issues.some(
      (issue) => issue.code === "custom" && issue.path[0] === "endDay",
    );
    return backwards ? failure(es.timeline.errors.endBeforeStart) : invalid();
  }
  const event = parsed.data;
  const [firstId, ...rest] = event.playthroughIds;
  return inWorld(event.worldSlug, async (supabase, worldId) => {
    const missing =
      (await missingIn(supabase, worldId, [
        ["timelines", event.timelineId],
        ["timeline_lanes", event.laneId],
        ["pages", event.pageId ?? null],
        ["expansions", event.expansionId],
      ])) ?? (await playthroughsMissing(supabase, worldId, event.playthroughIds));
    if (missing) return missing;
    const newId = crypto.randomUUID();
    const inserted = await supabase.from("timeline_events").insert({
      id: newId,
      world_id: worldId,
      timeline_id: event.timelineId,
      lane_id: event.laneId,
      title: event.title,
      summary: event.summary,
      ...(event.pageId !== undefined && { page_id: event.pageId }),
      start_day: event.startDay,
      end_day: event.endDay,
      precision: event.precision,
      expansion_id: event.expansionId,
      visibility: event.visibility,
      visible_to: event.visibleTo,
      playthrough_id: firstId,
    });
    if (inserted.error) return dbFailure(inserted.error);
    const copied = await supabase.rpc("copy_event_to_playthroughs", {
      p_event_id: newId,
      p_playthrough_ids: rest,
    });
    if (copied.error) {
      // todo o nada: el evento recién creado no se queda solo
      const cleaned = await supabase
        .from("timeline_events")
        .delete()
        .eq("id", newId)
        .eq("world_id", worldId);
      if (cleaned.error) console.error("limpiar evento", cleaned.error.code, cleaned.error.message);
      return dbFailure(copied.error);
    }
    return { ok: true, id: newId };
  });
}

/** Pasa ESE evento a historia común y dice cuántas copias suyas quedan en otras partidas. */
export async function makeEventCommon(
  raw: z.input<typeof targetInput>,
): Promise<{ ok: true; others: number } | { ok: false; error: string }> {
  const parsed = targetInput.safeParse(raw);
  if (!parsed.success) return invalid() as { ok: false; error: string };
  const { id } = parsed.data;
  let others = 0;
  const done = await inWorld(parsed.data.worldSlug, async (supabase, worldId) => {
    const missing = await missingIn(supabase, worldId, [["timeline_events", id]]);
    if (missing) return missing;
    const { data, error } = await supabase.rpc("make_event_common", { p_event_id: id });
    if (error) return dbFailure(error);
    others = typeof data === "number" ? data : 0;
    return { ok: true };
  });
  return done.ok ? { ok: true, others } : done;
}
