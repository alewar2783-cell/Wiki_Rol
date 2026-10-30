import "server-only";
import { createSupabaseServerClient } from "@/server/supabase";

// Sesiones de juego (F5.4). No son secretas (W-06): cualquier miembro ve las de cualquier
// partida. Su página de resumen, sí: solo llega si quien mira puede verla (RLS de pages).

export type GameSession = {
  id: string;
  number: number;
  title: string | null;
  startedAt: string;
  endedAt: string | null;
  /** La página de resumen, si quien mira puede verla (nace oculta: al principio, solo el GM). */
  summaryPageId: string | null;
};

type SessionRow = {
  id: string;
  playthrough_id: string;
  number: number;
  title: string | null;
  started_at: string;
  ended_at: string | null;
  pages: { id: string } | null;
};

const toSession = (row: SessionRow): GameSession => ({
  id: row.id,
  number: row.number,
  title: row.title,
  startedAt: row.started_at,
  endedAt: row.ended_at,
  summaryPageId: row.pages?.id ?? null,
});

const COLUMNS =
  "id, playthrough_id, number, title, started_at, ended_at, pages!game_sessions_summary_page_id_fkey(id)";

/** Las sesiones de cada partida del mundo, de la más nueva a la más antigua. */
export async function listWorldSessions(worldId: string): Promise<Map<string, GameSession[]>> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("game_sessions")
    .select(COLUMNS)
    .eq("world_id", worldId)
    .order("number", { ascending: false });
  const byPlaythrough = new Map<string, GameSession[]>();
  for (const row of (data ?? []) as SessionRow[]) {
    const list = byPlaythrough.get(row.playthrough_id) ?? [];
    list.push(toSession(row));
    byPlaythrough.set(row.playthrough_id, list);
  }
  return byPlaythrough;
}

/** La sesión en curso de una partida (o null). */
export async function getActiveSession(playthroughId: string): Promise<GameSession | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("game_sessions")
    .select(COLUMNS)
    .eq("playthrough_id", playthroughId)
    .is("ended_at", null)
    .maybeSingle();
  return data ? toSession(data as SessionRow) : null;
}
