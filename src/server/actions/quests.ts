"use server";

import { generateKeyBetween, generateNKeysBetween } from "fractional-indexing";
import { z } from "zod";
import { es } from "@/i18n/es";
import { questInputSchema } from "@/lib/quests/parse";
import { questStatuses, type QuestLibrary } from "@/lib/quests/types";
import type { EventInitial } from "@/lib/timeline/form";
import type { Precision } from "@/engines/calendar";
import { getQuestLibrary, getQuestPageTitles } from "@/server/queries/quests";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";
import { createSupabaseServerClient } from "@/server/supabase";
import { type EventEditor, loadEventEditor } from "./timelines";

// Guardar misiones, enlaces y estados (F11d). Quién puede lo decide la base (RLS y set_quest_status); acá se valida lo
// que se manda, se comprueba que cada id sea de este mundo y se traducen sus errores.

export type QuestOutcome = { ok: true; id?: string } | { ok: false; error: string };

type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;
type DbError = { code?: string; message?: string };
type Written = { data: { id: string }[] | null; error: DbError | null };
type Owned = "campaigns" | "quests" | "pages" | "expansions" | "playthroughs" | "timeline_events";

const failure = (error: string): QuestOutcome => ({ ok: false, error });
const invalid = () => failure(es.quests.errors.invalid);
const notFound = () => failure(es.quests.errors.notFound);

function dbFailure({ code, message }: DbError): QuestOutcome {
  const errors = es.quests.errors;
  if (code === "42501") return failure(errors.onlyGm);
  if (code === "P0002") return notFound();
  if (code === "23503") return failure(errors.missing);
  if (code === "23505") return failure(errors.duplicateLink);
  if (code === "22023") return invalid(); // set_quest_status pide datos válidos
  if (code === "23514") {
    // los disparadores de límites hablan en español: el mensaje dice cuál fue
    if (message?.includes("máximo")) {
      return failure(message.includes("enlaces") ? errors.linkLimit : errors.questLimit);
    }
    return invalid();
  }
  return failure(errors.generic);
}

/** Las reglas no dan error al escribir lo que no se puede: simplemente no cambian ninguna fila. */
function settle(result: Written, id?: string): QuestOutcome {
  if (result.error) return dbFailure(result.error);
  if (!result.data?.length) return notFound();
  return id ? { ok: true, id } : { ok: true };
}

/** Escribe en el mundo, si quien lo pide puede; si no, dice por qué. */
async function inWorld(
  slug: string,
  write: (supabase: Supabase, worldId: string) => Promise<QuestOutcome>,
): Promise<QuestOutcome> {
  const world = await getWorldContext(slug);
  if (!world) return failure(es.quests.errors.onlyGm);
  if (await getViewAs(world)) return failure(es.dice.errors.viewAs);
  if (world.myRole !== "gm") return failure(es.quests.errors.onlyGm);
  return write(await createSupabaseServerClient(), world.id);
}

/** Lo que haya que decir si alguno de los ids (los nulos se saltan) no es de este mundo; si no, null. */
async function missingIn(
  supabase: Supabase,
  worldId: string,
  wanted: [Owned, string | null][],
): Promise<QuestOutcome | null> {
  for (const [table, id] of wanted) {
    if (!id) continue;
    // Ojo: `authenticated` no puede pedir `pages.deleted_at` («permission denied»): solo id y world_id.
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
  table: "quests" | "quest_links",
  raw: z.input<typeof targetInput>,
): Promise<QuestOutcome> {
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

// --- Misiones --------------------------------------------------------------------------------------

const saveQuestInput = z.intersection(z.object({ worldSlug, id: rowId }), questInputSchema);

/** Crea (id nulo, al final de su campaña) o cambia una misión. No cambia de campaña. */
export async function saveQuest(raw: z.input<typeof saveQuestInput>): Promise<QuestOutcome> {
  const parsed = saveQuestInput.safeParse(raw);
  if (!parsed.success) {
    const backwards = parsed.error.issues.some(
      (issue) => issue.code === "custom" && issue.path[0] === "suggestedEndDay",
    );
    if (!backwards) return invalid();
    const start = (raw as { suggestedStartDay?: number | null }).suggestedStartDay;
    return failure(
      start === null || start === undefined
        ? es.quests.errors.endNeedsStart
        : es.quests.errors.endBeforeStart,
    );
  }
  const quest = parsed.data;
  const { id, campaignId } = quest;
  const values = {
    title: quest.title,
    ...(quest.pageId !== undefined && { page_id: quest.pageId }),
    requirements: quest.requirements,
    rewards: quest.rewards,
    suggested_start_day: quest.suggestedStartDay,
    suggested_end_day: quest.suggestedEndDay,
    expansion_id: quest.expansionId,
  };
  return inWorld(quest.worldSlug, async (supabase, worldId) => {
    const missing = await missingIn(supabase, worldId, [
      ["campaigns", campaignId],
      ["pages", quest.pageId ?? null],
      ["expansions", quest.expansionId],
    ]);
    if (missing) return missing;
    if (id) {
      return settle(
        await supabase
          .from("quests")
          .update(values)
          .eq("id", id)
          .eq("world_id", worldId)
          .eq("campaign_id", campaignId)
          .select("id"),
        id,
      );
    }
    const siblings = await supabase
      .from("quests")
      .select("position")
      .eq("campaign_id", campaignId)
      .eq("world_id", worldId)
      .order("position", { ascending: false });
    if (siblings.error) return dbFailure(siblings.error);
    const newId = crypto.randomUUID();
    const { error } = await supabase.from("quests").insert({
      ...values,
      id: newId,
      world_id: worldId,
      campaign_id: campaignId,
      position: generateKeyBetween(siblings.data?.[0]?.position ?? null, null),
    });
    return error ? dbFailure(error) : { ok: true, id: newId };
  });
}

/** Borra una misión con sus enlaces y sus estados en las partidas. */
export async function deleteQuest(raw: z.input<typeof targetInput>): Promise<QuestOutcome> {
  return remove("quests", raw);
}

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

/** Sube o baja una misión un lugar dentro de su campaña. */
export async function moveQuest(raw: z.input<typeof moveInput>): Promise<QuestOutcome> {
  const parsed = moveInput.safeParse(raw);
  if (!parsed.success) return invalid();
  const { id, direction } = parsed.data;
  return inWorld(parsed.data.worldSlug, async (supabase, worldId) => {
    const quest = await supabase
      .from("quests")
      .select("campaign_id")
      .eq("id", id)
      .eq("world_id", worldId)
      .maybeSingle();
    if (quest.error) return dbFailure(quest.error);
    if (!quest.data) return notFound();
    // el mismo orden que usa la biblioteca
    const siblings = await supabase
      .from("quests")
      .select("id, position")
      .eq("campaign_id", quest.data.campaign_id)
      .eq("world_id", worldId)
      .order("position")
      .order("title")
      .order("id");
    if (siblings.error) return dbFailure(siblings.error);
    const changes = moved(siblings.data ?? [], id, direction);
    if (!changes) return notFound();
    for (const change of changes) {
      const result = settle(
        await supabase
          .from("quests")
          .update({ position: change.position })
          .eq("id", change.id)
          .eq("world_id", worldId)
          .select("id"),
      );
      if (!result.ok) return result;
    }
    return { ok: true };
  });
}

// --- Enlaces ---------------------------------------------------------------------------------------

const linkInput = z.object({
  worldSlug,
  fromQuestId: z.guid(),
  toQuestId: z.guid(),
  kind: z.enum(["unlocks", "requires"]),
});

/** Une dos misiones («desbloquea» o «requiere»). La base exige que sean de la misma campaña. */
export async function saveQuestLink(raw: z.input<typeof linkInput>): Promise<QuestOutcome> {
  const parsed = linkInput.safeParse(raw);
  if (!parsed.success) return invalid();
  const { fromQuestId, toQuestId, kind } = parsed.data;
  if (fromQuestId === toQuestId) return invalid();
  return inWorld(parsed.data.worldSlug, async (supabase, worldId) => {
    const missing = await missingIn(supabase, worldId, [
      ["quests", fromQuestId],
      ["quests", toQuestId],
    ]);
    if (missing) return missing;
    const newId = crypto.randomUUID();
    const { error } = await supabase.from("quest_links").insert({
      id: newId,
      world_id: worldId,
      from_quest_id: fromQuestId,
      to_quest_id: toQuestId,
      kind,
    });
    return error ? dbFailure(error) : { ok: true, id: newId };
  });
}

/** Quita un enlace entre misiones. */
export async function deleteQuestLink(raw: z.input<typeof targetInput>): Promise<QuestOutcome> {
  return remove("quest_links", raw);
}

// --- Estado en una partida -------------------------------------------------------------------------

const statusInput = z.object({
  worldSlug,
  playthroughId: z.guid(),
  questId: z.guid(),
  status: z.enum(questStatuses),
  // el evento propuesto que se creó o se actualizó; sin mandarlo (o nulo) queda el que ya tenía
  eventId: z.guid().nullish(),
});

/** Cambia el estado de una misión en una partida; lo escribe set_quest_status (las tablas no se escriben directo). */
export async function setQuestStatus(raw: z.input<typeof statusInput>): Promise<QuestOutcome> {
  const parsed = statusInput.safeParse(raw);
  if (!parsed.success) return invalid();
  const { playthroughId, questId, status, eventId } = parsed.data;
  return inWorld(parsed.data.worldSlug, async (supabase, worldId) => {
    const missing = await missingIn(supabase, worldId, [
      ["playthroughs", playthroughId],
      ["quests", questId],
      ["timeline_events", eventId ?? null],
    ]);
    if (missing) return missing;
    const { error } = await supabase.rpc("set_quest_status", {
      p_playthrough_id: playthroughId,
      p_quest_id: questId,
      p_status: status,
      ...(eventId ? { p_event_id: eventId } : {}),
    });
    return error ? dbFailure(error) : { ok: true };
  });
}

// --- Lecturas del GM para el evento propuesto --------------------------------------------------------

type Loaded<T> = { ok: true; data: T } | { ok: false; error: string };
const bad = (error: string): { ok: false; error: string } => ({ ok: false, error });

/** Lo que el formulario de evento necesita y, si la misión ya tiene uno, ese evento para actualizarlo. */
export type QuestEventContext = { editor: EventEditor; existing: EventInitial | null };

const eventContextInput = z.object({ worldSlug, eventId: z.guid().nullish() });

/** El mundo, si quien pide es el GM y no está «viendo como» otro; si no, por qué no. */
async function gmWorld(slug: string) {
  const world = await getWorldContext(slug);
  if (!world) return bad(es.quests.errors.onlyGm);
  if (await getViewAs(world)) return bad(es.dice.errors.viewAs);
  return world.myRole === "gm" ? world : bad(es.quests.errors.onlyGm);
}

/** Se lee recién cuando el GM cambia una misión a «en curso» o «completada»: así la pantalla no carga nada de más. */
export async function loadQuestEventEditor(
  raw: z.input<typeof eventContextInput>,
): Promise<Loaded<QuestEventContext>> {
  const parsed = eventContextInput.safeParse(raw);
  if (!parsed.success) return bad(es.quests.errors.invalid);
  const world = await gmWorld(parsed.data.worldSlug);
  if ("ok" in world) return world;
  const loaded = await loadEventEditor(parsed.data.worldSlug);
  if (!loaded.ok) return loaded;
  const eventId = parsed.data.eventId;
  if (!eventId) return { ok: true, data: { editor: loaded.data, existing: null } };

  const supabase = await createSupabaseServerClient();
  const row = await supabase
    .from("timeline_events")
    .select(
      "id, timeline_id, lane_id, title, summary, page_id, start_day, end_day, precision, expansion_id, visibility, visible_to, playthrough_id",
    )
    .eq("id", eventId)
    .eq("world_id", world.id)
    .maybeSingle();
  if (row.error) return bad(es.quests.errors.generic);
  // si el evento ya no existe (se borró en otra pestaña), se propone uno nuevo
  if (!row.data) return { ok: true, data: { editor: loaded.data, existing: null } };
  const event = row.data;
  let pageTitle: string | null = null;
  if (event.page_id) {
    const titles = await getQuestPageTitles(world.id, [event.page_id]);
    pageTitle = titles[event.page_id] ?? null;
  }
  const playthroughName =
    loaded.data.campaigns
      .flatMap((campaign) => campaign.playthroughs)
      .find((one) => one.id === event.playthrough_id)?.name ?? null;
  const existing: EventInitial = {
    id: event.id,
    timelineId: event.timeline_id,
    laneId: event.lane_id,
    title: event.title,
    summary: event.summary,
    pageId: event.page_id,
    pageTitle,
    startDay: event.start_day,
    endDay: event.end_day,
    precision: event.precision as Precision,
    expansionId: event.expansion_id,
    visibility: event.visibility as "gm" | "all" | "custom",
    visibleTo: event.visible_to ?? [],
    playthroughId: event.playthrough_id,
    playthroughName,
  };
  return { ok: true, data: { editor: loaded.data, existing } };
}

const libraryInput = z.object({ worldSlug, campaignId: z.guid() });

/** La biblioteca de una campaña con sus estados, para los «Eventos predeterminados» de la línea de tiempo. */
export async function loadQuestLibrary(
  raw: z.input<typeof libraryInput>,
): Promise<Loaded<{ library: QuestLibrary; pageTitles: Record<string, string> }>> {
  const parsed = libraryInput.safeParse(raw);
  if (!parsed.success) return bad(es.quests.errors.invalid);
  const world = await gmWorld(parsed.data.worldSlug);
  if ("ok" in world) return world;
  const library = await getQuestLibrary(world.id, parsed.data.campaignId);
  if (!library) return bad(es.quests.predefined.loadError);
  const pageIds = [
    ...new Set(library.quests.flatMap((one) => (one.pageId ? [one.pageId] : []))),
  ];
  const pageTitles = pageIds.length > 0 ? await getQuestPageTitles(world.id, pageIds) : {};
  return { ok: true, data: { library, pageTitles } };
}
