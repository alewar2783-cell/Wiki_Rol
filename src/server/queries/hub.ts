import "server-only";
import { UUID } from "@/lib/theme/schema";
import { getSessionUser } from "@/server/session";
import { createSupabaseServerClient } from "@/server/supabase";
import { readOrThrow } from "@/server/read";

// El hub «¿Adónde ir?» (sistema de diseño v2): los mundos de la persona con su imagen, su partida, sus compañeros y la
// última sesión. Todo sale de lo que RLS deja leer: un jugador solo ve compañeros y sesiones de lo que ya puede ver.

export type HubCompanion = { id: string; name: string; portraitUrl: string | null };

export type HubWorld = {
  id: string;
  name: string;
  slug: string;
  myRole: "gm" | "player";
  /** La imagen de fondo del tema del mundo (sin la de campaña), o null. */
  imageUrl: string | null;
  /** GM: cuántas partidas tiene el mundo. */
  playthroughCount: number;
  /** Jugador: su partida activa y el personaje con el que juega. */
  playthrough: { name: string; character: string } | null;
  companions: HubCompanion[];
  /** La última sesión de su partida: en curso o la que terminó más tarde. */
  lastSession: { number: number; title: string | null; live: boolean; at: string } | null;
};

const imageOf = (slug: string, assetId: unknown) =>
  typeof assetId === "string" && UUID.test(assetId) ? `/w/${slug}/imagen/${assetId}` : null;

export async function listHubWorlds(): Promise<HubWorld[]> {
  const supabase = await createSupabaseServerClient();
  const user = await getSessionUser();
  if (!user) return [];

  const members = await readOrThrow(
    supabase
      .from("world_members")
      .select("role, active_participation_id, worlds(id, name, slug)")
      .eq("user_id", user.id)
      .order("joined_at", { ascending: false }),
    "listHubWorlds.miembros",
  );
  const worlds = (members ?? []).flatMap((row) =>
    row.worlds ? [{ ...row.worlds, role: row.role, active: row.active_participation_id }] : [],
  );
  if (worlds.length === 0) return [];
  const worldIds = worlds.map((world) => world.id);
  const activeIds = worlds.flatMap((world) => (world.active ? [world.active] : []));

  const [themes, playthroughs, mine] = await Promise.all([
    readOrThrow(
      supabase
        .from("themes")
        .select("world_id, background")
        .in("world_id", worldIds)
        .is("campaign_id", null),
      "listHubWorlds.temas",
    ),
    readOrThrow(
      supabase
        .from("playthroughs")
        .select("id, world_id")
        .in("world_id", worldIds)
        .is("deleted_at", null),
      "listHubWorlds.partidas",
    ),
    activeIds.length === 0
      ? Promise.resolve([])
      : readOrThrow(
          supabase
            .from("participations")
            .select("id, playthrough_id, playthroughs(name), characters(name)")
            .in("id", activeIds),
          "listHubWorlds.participaciones",
        ),
  ]);

  const playthroughIds = (mine ?? []).map((one) => one.playthrough_id);
  const [companions, sessions] =
    playthroughIds.length === 0
      ? [[], []]
      : await Promise.all([
          readOrThrow(
            supabase
              .from("participations")
              .select("id, playthrough_id, characters(name, portrait_asset_id)")
              .in("playthrough_id", playthroughIds)
              .eq("status", "active"),
            "listHubWorlds.companeros",
          ),
          readOrThrow(
            supabase
              .from("game_sessions")
              .select("playthrough_id, number, title, started_at, ended_at")
              .in("playthrough_id", playthroughIds)
              .order("number", { ascending: false }),
            "listHubWorlds.sesiones",
          ),
        ]);

  return worlds.map((world) => {
    const background = (themes ?? []).find((one) => one.world_id === world.id)?.background as {
      assetId?: unknown;
    } | null;
    const participation = (mine ?? []).find((one) => one.id === world.active) ?? null;
    const isPlayer = world.role !== "gm";
    const session =
      isPlayer && participation
        ? ((sessions ?? []).find((one) => one.playthrough_id === participation.playthrough_id) ??
          null)
        : null;
    return {
      id: world.id,
      name: world.name,
      slug: world.slug,
      myRole: world.role === "gm" ? "gm" : "player",
      imageUrl: imageOf(world.slug, background?.assetId),
      playthroughCount: (playthroughs ?? []).filter((one) => one.world_id === world.id).length,
      playthrough:
        isPlayer && participation
          ? {
              name: participation.playthroughs?.name ?? "",
              character: participation.characters?.name ?? "",
            }
          : null,
      companions:
        isPlayer && participation
          ? (companions ?? [])
              .filter(
                (one) =>
                  one.playthrough_id === participation.playthrough_id &&
                  one.id !== participation.id,
              )
              .map((one) => ({
                id: one.id,
                name: one.characters?.name ?? "",
                portraitUrl: imageOf(world.slug, one.characters?.portrait_asset_id),
              }))
          : [],
      lastSession: session
        ? {
            number: session.number,
            title: session.title,
            live: session.ended_at === null,
            at: session.ended_at ?? session.started_at,
          }
        : null,
    };
  });
}
