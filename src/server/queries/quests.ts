import "server-only";
import { z } from "zod";
import { parseDiary, parseQuestLinks, parseQuests, parseQuestStates } from "@/lib/quests/parse";
import type { DiaryPlaythrough, QuestLibrary } from "@/lib/quests/types";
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
