import "server-only";
import { z } from "zod";
import { parseDiary, parseQuestLinks, parseQuests, parseQuestStates } from "@/lib/quests/parse";
import type { DiaryPlaythrough, QuestLibrary, QuestStatus } from "@/lib/quests/types";
import type { WorldContext } from "@/server/queries/worlds";
import { createSupabaseServerClient } from "@/server/supabase";

// Lectura de misiones (F11d). El GM lee las tablas (RLS solo-GM); los jugadores, solo get_quest_diary, que ya filtra
// lo revelado de sus partidas.

/** Cuántos ids van en cada consulta: viajan en la dirección, que tiene un largo máximo. */
const CHUNK = 100;

const questColumns =
  "id, campaign_id, title, page_id, requirements, rewards, suggested_start_day, suggested_end_day, expansion_id, position";

/**
 * La biblioteca de una campaña con el estado de cada misión en cada una de sus partidas. Solo para el GM. Null si la
 * campaña no es de este mundo o está en la papelera, o si una lectura falla (no es lo mismo que no tener misiones).
 */
export async function getQuestLibrary(
  worldId: string,
  campaignId: string,
): Promise<QuestLibrary | null> {
  if (!z.guid().safeParse(campaignId).success) return null;
  const supabase = await createSupabaseServerClient();
  const fail = (what: string, error: { code?: string; message?: string }) => {
    console.error(what, error.code, error.message);
    return null;
  };

  const campaign = await supabase
    .from("campaigns")
    .select("id")
    .eq("id", campaignId)
    .eq("world_id", worldId)
    .is("deleted_at", null)
    .maybeSingle();
  if (campaign.error) return fail("quests campaign", campaign.error);
  if (!campaign.data) return null;

  const [quests, playthroughs] = await Promise.all([
    supabase
      .from("quests")
      .select(questColumns)
      .eq("campaign_id", campaignId)
      .eq("world_id", worldId)
      .order("position")
      .order("title")
      .order("id"),
    supabase
      .from("playthroughs")
      .select("id, name")
      .eq("campaign_id", campaignId)
      .eq("world_id", worldId)
      .is("deleted_at", null)
      .order("created_at")
      .order("id"),
  ]);
  if (quests.error) return fail("quests", quests.error);
  if (playthroughs.error) return fail("quests playthroughs", playthroughs.error);

  const parsedQuests = parseQuests(quests.data);
  const ids = parsedQuests.map((quest) => quest.id);
  const rawLinks: unknown[] = [];
  for (let at = 0; at < ids.length; at += CHUNK) {
    const links = await supabase
      .from("quest_links")
      .select("id, from_quest_id, to_quest_id, kind")
      .eq("world_id", worldId)
      .in("from_quest_id", ids.slice(at, at + CHUNK));
    if (links.error) return fail("quest_links", links.error);
    rawLinks.push(...(links.data ?? []));
  }

  const people = (playthroughs.data ?? []).map((one) => ({ id: one.id, name: one.name }));
  const rawStates: unknown[] = [];
  for (const one of people) {
    const states = await supabase
      .from("playthrough_quests")
      .select("playthrough_id, quest_id, status, timeline_event_id")
      .eq("world_id", worldId)
      .eq("playthrough_id", one.id);
    if (states.error) return fail("playthrough_quests", states.error);
    rawStates.push(...(states.data ?? []));
  }

  return {
    quests: parsedQuests,
    links: parseQuestLinks(rawLinks),
    states: parseQuestStates(rawStates),
    playthroughs: people,
  };
}

/**
 * El diario de misiones de quien mira (o del jugador al que «ve como» el GM), agrupado por partida. Un GM sin «ver
 * como» recibe una lista vacía: usa la biblioteca. Null si la lectura falla.
 */
export async function getQuestDiary(
  worldId: string,
  viewAs?: string | null,
): Promise<DiaryPlaythrough[] | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("get_quest_diary", {
    p_world_id: worldId,
    ...(viewAs ? { p_as_participation: viewAs } : {}),
  });
  if (error) {
    console.error("get_quest_diary", error.code, error.message);
    return null;
  }
  return parseDiary(data);
}

const OPEN = new Set<QuestStatus>(["available", "active"]);

/**
 * Cuántas misiones hay abiertas (disponibles o en curso): para el GM, en su partida en curso; para un jugador, las de su
 * diario, que ya viene recortado. Null si no se puede saber.
 */
export async function countOpenQuests(
  world: WorldContext,
  viewAs?: string | null,
): Promise<number | null> {
  if (world.myRole === "gm" && !viewAs) {
    const current = world.currentPlaythrough;
    if (!current?.campaignId) return null;
    const library = await getQuestLibrary(world.id, current.campaignId);
    return (
      library?.states.filter((one) => one.playthroughId === current.id && OPEN.has(one.status))
        .length ?? null
    );
  }
  const diary = await getQuestDiary(world.id, viewAs);
  return (
    diary?.flatMap((one) => one.quests).filter((quest) => OPEN.has(quest.status)).length ?? null
  );
}

/** Las campañas del mundo (sin las de la papelera), en su orden; null si la lectura falla. Para el GM. */
export async function getQuestCampaigns(
  worldId: string,
): Promise<{ id: string; name: string }[] | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("campaigns")
    .select("id, name")
    .eq("world_id", worldId)
    .is("deleted_at", null)
    .order("position")
    .order("name")
    .order("id");
  if (error) {
    console.error("quests campaigns", error.code, error.message);
    return null;
  }
  return data ?? [];
}

/**
 * Los títulos de las páginas enlazadas por las misiones, por id de página. Ojo: `authenticated` no puede pedir
 * `pages.deleted_at` («permission denied»), así que no se filtra por él.
 */
export async function getQuestPageTitles(
  worldId: string,
  pageIds: string[],
): Promise<Record<string, string>> {
  const supabase = await createSupabaseServerClient();
  const titles: Record<string, string> = {};
  for (let at = 0; at < pageIds.length; at += CHUNK) {
    const { data, error } = await supabase
      .from("pages")
      .select("id, title")
      .eq("world_id", worldId)
      .in("id", pageIds.slice(at, at + CHUNK));
    if (error) {
      console.error("quests page titles", error.code, error.message);
      continue;
    }
    for (const row of data ?? []) titles[row.id] = row.title;
  }
  return titles;
}

/** La partida del personaje activo (para ofrecer pruebas de su diario solo en sus misiones); null si no se lee. */
export async function getParticipationPlaythrough(participationId: string): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("participations")
    .select("playthrough_id")
    .eq("id", participationId)
    .maybeSingle();
  return data?.playthrough_id ?? null;
}
