import "server-only";
import { z } from "zod";
import { chooseFogRow } from "@/lib/fog/choose";
import { parsePlayerDungeon } from "@/lib/dungeons/player-parse";
import type { PlayerRead } from "@/lib/dungeons/player-live";
import type { PlayerDungeon, PlayerDungeonSummary } from "@/lib/dungeons/player-types";
import { createSupabaseServerClient } from "@/server/supabase";
import { getViewAs } from "@/server/queries/view-as";
import type { WorldContext } from "@/server/queries/worlds";

// Lectura de las mazmorras para JUGADORES (etapa 3). Un jugador nunca lee las tablas de mazmorras: solo llama a dos
// funciones `security definer` de la base (`get_player_dungeon`, `list_player_dungeons`) que ya devuelven lo recortado
// a lo que el GM mostró. Aquí se elige UNA sola partida (la del jugador, o la de «Ver como…» del GM) y se comprueba la
// forma de lo que vuelve. La partida la decide siempre el servidor: jamás viene del cliente.
//
// Cada lectura distingue tres casos (`PlayerRead`): `ok`, `none` («no hay nada que mostrarte»: la página responde 404)
// y `failed` (no se pudo leer: nunca se confunde con «no hay nada»).

const isUuid = (value: string) => z.uuid().safeParse(value).success;

type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;
type RpcError = { code?: string; message?: string };

// TODO(Mazmorras 3, tarea 1): `get_player_dungeon` y `list_player_dungeons` todavía no están en `database.types.ts`;
// cuando se regeneren los tipos, esto se reemplaza por `supabase.rpc("get_player_dungeon", { ... })` tipado.
type LooseRpc = {
  rpc: (
    fn: "get_player_dungeon" | "list_player_dungeons",
    args: Record<string, string | null>,
  ) => PromiseLike<{ data: unknown; error: RpcError | null }>;
};
const rpc = (
  supabase: Supabase,
  fn: Parameters<LooseRpc["rpc"]>[0],
  args: Record<string, string | null>,
) => (supabase as unknown as LooseRpc).rpc(fn, args);

/** 42501 (insufficient_privilege): quien llama no pertenece a la partida; para el jugador es «no hay nada». */
const isDenied = (error: RpcError) => error.code === "42501";

const ok = <T>(data: T): PlayerRead<T> => ({ status: "ok", data });
const none = <T>(): PlayerRead<T> => ({ status: "none" });
const failed = <T>(): PlayerRead<T> => ({ status: "failed" });

/**
 * La partida desde la que se mira la vista de jugadores:
 * - Jugador: la de su participación activa («Jugando como»); sin activa, la única que tenga o la más reciente
 *   (la misma regla que la niebla de mapas: `chooseFogRow`).
 * - GM en «Ver como…»: la de esa participación (para ver lo que ve el jugador).
 * - GM sin «Ver como…»: ninguna (`none`): el GM usa el editor, no la vista de jugadores.
 * `failed` si no se pudo leer (no se confunde con «sin partida»).
 */
export async function getPlayerPlaythrough(world: WorldContext): Promise<PlayerRead<string>> {
  const supabase = await createSupabaseServerClient();

  if (world.myRole === "gm") {
    const viewAs = await getViewAs(world);
    if (!viewAs) return none();
    const { data, error } = await supabase
      .from("participations")
      .select("playthrough_id")
      .eq("id", viewAs.id)
      .eq("world_id", world.id)
      .maybeSingle();
    if (error) return failed();
    return data ? ok(data.playthrough_id) : none();
  }

  const active = world.myParticipations.find(
    (participation) => participation.id === world.activeParticipationId,
  );
  if (active?.playthroughId) return ok(active.playthroughId);

  const mine = world.myParticipations.map((participation) => participation.id);
  if (mine.length === 0) return none();
  const { data, error } = await supabase
    .from("participations")
    .select("playthrough_id, joined_at")
    .eq("world_id", world.id)
    .eq("status", "active")
    .in("id", mine);
  if (error) return failed();
  const chosen = chooseFogRow(
    (data ?? []).map((row) => ({ playthroughId: row.playthrough_id, updatedAt: row.joined_at })),
    null,
  );
  return chosen ? ok(chosen.playthroughId) : none();
}

/**
 * Lo que ve la partida del jugador de una mazmorra (en el piso pedido, o el del grupo, o el primero con algo
 * visible). `none` si no hay nada visible (o la mazmorra no existe para él): la página responde 404.
 */
export async function getPlayerDungeon(
  world: WorldContext,
  dungeonId: string,
  floorId?: string | null,
): Promise<PlayerRead<PlayerDungeon>> {
  if (!isUuid(dungeonId)) return none();
  const playthrough = await getPlayerPlaythrough(world);
  if (playthrough.status !== "ok") return playthrough.status === "none" ? none() : failed();
  const playthroughId = playthrough.data;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await rpc(supabase, "get_player_dungeon", {
    p_dungeon_id: dungeonId,
    p_playthrough_id: playthroughId,
    p_floor_id: floorId && isUuid(floorId) ? floorId : null,
  });
  if (error) return isDenied(error) ? none() : failed();
  if (data === null || data === undefined) return none();
  const parsed = parsePlayerDungeon(data);
  // Defensa en profundidad: lo que vuelve tiene que ser de la mazmorra y la partida pedidas
  if (
    !parsed ||
    parsed.playthroughId.toLowerCase() !== playthroughId.toLowerCase() ||
    parsed.dungeon.id.toLowerCase() !== dungeonId.toLowerCase()
  ) {
    return failed();
  }
  return ok(parsed);
}

const summaries = z.array(z.object({ id: z.string().min(1), name: z.string() }));

/** Las mazmorras del mundo con algo visible para la partida del jugador. Sin partida o sin permiso, lista vacía. */
export async function listPlayerDungeons(
  world: WorldContext,
): Promise<PlayerRead<PlayerDungeonSummary[]>> {
  const playthrough = await getPlayerPlaythrough(world);
  if (playthrough.status === "failed") return failed();
  if (playthrough.status === "none") return ok([]);

  const supabase = await createSupabaseServerClient();
  const { data, error } = await rpc(supabase, "list_player_dungeons", {
    p_playthrough_id: playthrough.data,
  });
  if (error) return isDenied(error) ? ok([]) : failed();
  const parsed = summaries.safeParse(data ?? []);
  return parsed.success ? ok(parsed.data) : failed();
}
