import "server-only";
import { type RollLog, type RollRow, toRollEntry } from "@/lib/dice/log";
import { getRollPortraits } from "@/server/queries/roll-portraits";
import { getActiveSession } from "@/server/queries/sessions";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";
import { createSupabaseServerClient } from "@/server/supabase";

const PAGE_SIZE = 50;

/**
 * El registro de tiradas de la partida (como lo ve el usuario, o como el personaje de "Ver
 * como…"), por páginas de 50: `before` pide las anteriores a esa hora (LOG-05).
 */
export async function getRollLog(
  worldSlug: string,
  before?: string | null,
): Promise<RollLog | null> {
  const world = await getWorldContext(worldSlug);
  if (!world) return null;
  const viewAs = await getViewAs(world);
  const supabase = await createSupabaseServerClient();
  const beforeTime = before && !Number.isNaN(Date.parse(before)) ? before : undefined;
  const { data } = await supabase.rpc("get_roll_log", {
    p_world_id: world.id,
    p_limit: PAGE_SIZE + 1,
    ...(viewAs ? { p_as_participation: viewAs.id } : {}),
    ...(beforeTime ? { p_before: beforeTime } : {}),
  });
  const rows = (data ?? []) as RollRow[];

  // La partida del registro: la del personaje de "Ver como…", la partida en curso del GM o la
  // del personaje activo del jugador (la misma que elige get_roll_log)
  let playthroughId: string | null = null;
  if (viewAs) {
    const { data: participation } = await supabase
      .from("participations")
      .select("playthrough_id")
      .eq("id", viewAs.id)
      .maybeSingle();
    playthroughId = participation?.playthrough_id ?? null;
  } else if (world.myRole === "gm") {
    playthroughId = world.currentPlaythrough?.id ?? null;
  } else {
    playthroughId =
      world.myParticipations.find((part) => part.id === world.activeParticipationId)
        ?.playthroughId ?? null;
  }
  const entries = rows.slice(0, PAGE_SIZE).map(toRollEntry);
  const names = new Set(entries.flatMap((entry) => entry.who.character ?? []));
  const [active, portraits] = playthroughId
    ? await Promise.all([
        getActiveSession(playthroughId),
        // Un retrato que no se pudo leer no tapa el registro: queda la inicial
        names.size > 0 ? getRollPortraits(world.slug, playthroughId, names).catch(() => ({})) : {},
      ])
    : [null, {}];

  return {
    entries,
    hasMore: rows.length > PAGE_SIZE,
    playthroughId,
    activeSession: active ? { id: active.id, number: active.number, title: active.title } : null,
    portraits,
  };
}
