import "server-only";
import { chooseFogRow } from "@/lib/fog/choose";
import { createSupabaseServerClient } from "@/server/supabase";
import { getViewAs } from "@/server/queries/view-as";
import type { WorldContext } from "@/server/queries/worlds";

// F9b (niebla de guerra): qué niebla ve quien mira un mapa. Todo va con el cliente del usuario: RLS
// deja pasar solo las filas de sus partidas (o todas, si es GM), y aquí además se elige UNA sola
// partida, de modo que la máscara de otra partida nunca sale de este módulo.

/** La niebla de un mapa para una partida, lista para dibujar. */
export type FogData = {
  playthroughId: string;
  cols: number;
  rows: number;
  cell: number;
  /** Base64 de la máscara de bits (1 = revelada). */
  mask: string;
  updatedAt: string;
  /** `gm`: la ve y la edita el GM (translúcida); `player`: como la ve un jugador (opaca, sin herramientas). */
  mode: "player" | "gm";
};

export type FogViewer = {
  fog: FogData | null;
  /** La partida que el GM puede editar ahora; `null` para jugadores, «Ver como…» o sin partida en curso. */
  editable: { playthroughId: string; playthroughName: string } | null;
  reason: "no-playthrough" | "view-as" | null;
  /**
   * Solo está (en `true`) cuando falló la lectura de la niebla. Un cliente que ya tenía una máscara
   * tiene que CONSERVARLA: una lectura fallida no significa «se quitó la niebla».
   */
  failed?: true;
};

const FOG_COLUMNS = "playthrough_id, cols, rows, cell, mask, updated_at";

type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;

type ChosenRow = {
  playthroughId: string;
  cols: number;
  rows: number;
  cell: number;
  mask: string;
  updatedAt: string;
};

/**
 * La fila de niebla de ese mapa que corresponde a la partida activa (ver `chooseFogRow`), o `null`
 * (sin niebla, o si la lectura falló). `failed` avisa de lo segundo.
 */
async function readFogRow(
  supabase: Supabase,
  worldId: string,
  mapId: string,
  activePlaythroughId: string | null,
): Promise<{ row: ChosenRow | null; failed: boolean }> {
  const { data, error } = await supabase
    .from("map_fog")
    .select(FOG_COLUMNS)
    .eq("map_id", mapId)
    .eq("world_id", worldId);
  if (error) return { row: null, failed: true };
  const rows: ChosenRow[] = (data ?? []).map((row) => ({
    playthroughId: row.playthrough_id,
    cols: row.cols,
    rows: row.rows,
    cell: row.cell,
    mask: row.mask,
    updatedAt: row.updated_at,
  }));
  return { row: chooseFogRow(rows, activePlaythroughId), failed: false };
}

const failedFlag = (failed: boolean): { failed?: true } => (failed ? { failed: true } : {});

const toFog = (row: ChosenRow | null, mode: FogData["mode"]): FogData | null =>
  row ? { ...row, mode } : null;

/**
 * La niebla que ve quien mira el mapa `mapId` del mundo `world`:
 * - GM: la de la partida en curso (con `editable`); sin partida en curso, nada que editar.
 * - GM en «Ver como…»: la de la partida de esa participación, como la vería el jugador (sin `editable`).
 * - Jugador: la de su participación activa; sin activa, la única que tenga o la más reciente.
 * Ante un error de lectura devuelve «sin niebla» con `failed: true` (y `editable` si el GM tenía partida
 * en curso): el cliente debe conservar su máscara anterior.
 */
export async function getFogForViewer(world: WorldContext, mapId: string): Promise<FogViewer> {
  const supabase = await createSupabaseServerClient();

  if (world.myRole === "gm") {
    const viewAs = await getViewAs(world);
    if (viewAs) {
      const { data: participation, error: participationError } = await supabase
        .from("participations")
        .select("playthrough_id")
        .eq("id", viewAs.id)
        .eq("world_id", world.id)
        .maybeSingle();
      if (participationError) return { fog: null, editable: null, reason: "view-as", failed: true };
      if (!participation) return { fog: null, editable: null, reason: "view-as" };
      const { row, failed } = await readFogRow(
        supabase,
        world.id,
        mapId,
        participation.playthrough_id,
      );
      return {
        fog: toFog(row, "player"),
        editable: null,
        reason: "view-as",
        ...failedFlag(failed),
      };
    }

    const current = world.currentPlaythrough;
    if (!current) return { fog: null, editable: null, reason: "no-playthrough" };
    const { row, failed } = await readFogRow(supabase, world.id, mapId, current.id);
    return {
      fog: toFog(row, "gm"),
      editable: { playthroughId: current.id, playthroughName: current.name },
      reason: null,
      ...failedFlag(failed),
    };
  }

  const active = world.myParticipations.find(
    (participation) => participation.id === world.activeParticipationId,
  );
  const { row, failed } = await readFogRow(
    supabase,
    world.id,
    mapId,
    active?.playthroughId ?? null,
  );
  return { fog: toFog(row, "player"), editable: null, reason: null, ...failedFlag(failed) };
}
