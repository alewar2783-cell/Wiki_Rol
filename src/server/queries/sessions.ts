import "server-only";
import { type RollEntry, type RollRow, toRollEntry } from "@/lib/dice/log";
import { sessionEnd } from "@/lib/sessions/report";
import { readOrThrow } from "@/server/read";
import { createSupabaseServerClient } from "@/server/supabase";

// Sesiones de juego (F5.4). No son secretas (W-06): cualquier miembro ve las de cualquier
// partida. Su página de resumen, sí: la columna no se lee desde afuera, y `get_session_summaries` da solo las que quien
// mira puede abrir. Que una sesión tenga un resumen oculto no se le dice a nadie más que al GM.

export type GameSession = {
  id: string;
  number: number;
  title: string | null;
  startedAt: string;
  /** Cuándo terminó (una automática con 3 h sin actividad ya cuenta como terminada). */
  endedAt: string | null;
  /** Se abrió sola (AUDIT-05): alguien tiró dados o movió su ficha sin sesión iniciada. */
  auto: boolean;
  playthroughId: string;
  /** La página de resumen, si quien mira puede verla (nace oculta: al principio, solo el GM). */
  summaryPageId: string | null;
};
/** Una sesión suelta, sin su resumen. */
type LoneSession = Omit<GameSession, "summaryPageId">;

type SessionRow = {
  id: string;
  playthrough_id: string;
  number: number;
  title: string | null;
  started_at: string;
  ended_at: string | null;
  auto_created: boolean;
  last_activity_at: string;
};

const toSession = (row: SessionRow): LoneSession => ({
  id: row.id,
  number: row.number,
  title: row.title,
  startedAt: row.started_at,
  endedAt: sessionEnd({
    endedAt: row.ended_at,
    auto: row.auto_created,
    lastActivityAt: row.last_activity_at,
  }),
  auto: row.auto_created,
  playthroughId: row.playthrough_id,
});

const COLUMNS =
  "id, playthrough_id, number, title, started_at, ended_at, auto_created, last_activity_at";

/** Las sesiones de cada partida del mundo, de la más nueva a la más antigua. */
export async function listWorldSessions(worldId: string): Promise<Map<string, GameSession[]>> {
  const supabase = await createSupabaseServerClient();
  const [{ data }, { data: summaries }] = await Promise.all([
    supabase
      .from("game_sessions")
      .select(COLUMNS)
      .eq("world_id", worldId)
      .order("number", { ascending: false }),
    supabase.rpc("get_session_summaries", { p_world_id: worldId }),
  ]);
  const summaryOf = new Map((summaries ?? []).map((row) => [row.session_id, row.page_id]));
  const byPlaythrough = new Map<string, GameSession[]>();
  for (const row of (data ?? []) as SessionRow[]) {
    const list = byPlaythrough.get(row.playthrough_id) ?? [];
    list.push({ ...toSession(row), summaryPageId: summaryOf.get(row.id) ?? null });
    byPlaythrough.set(row.playthrough_id, list);
  }
  return byPlaythrough;
}

/** Con qué plantilla nace el resumen de cada partida (solo el GM: a los demás la base no les devuelve filas). */
export async function getSummaryTemplates(worldId: string): Promise<Map<string, string>> {
  const supabase = await createSupabaseServerClient();
  const data = await readOrThrow(
    supabase
      .from("playthrough_session_templates")
      .select("playthrough_id, template_id")
      .eq("world_id", worldId),
    "getSummaryTemplates",
  );
  return new Map((data ?? []).map((row) => [row.playthrough_id, row.template_id]));
}

/** La sesión en curso de una partida (o null). */
export async function getActiveSession(playthroughId: string): Promise<LoneSession | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("game_sessions")
    .select(COLUMNS)
    .eq("playthrough_id", playthroughId)
    .is("ended_at", null)
    .maybeSingle();
  const session = data ? toSession(data as SessionRow) : null;
  // Una automática que lleva 3 h quieta ya no está en curso, aunque la base aún no la cerró
  return session && !session.endedAt ? session : null;
}

/** Una sesión (cualquier miembro del mundo puede verla, W-06). */
export async function getSession(sessionId: string): Promise<LoneSession | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("game_sessions")
    .select(COLUMNS)
    .eq("id", sessionId)
    .maybeSingle();
  return data ? toSession(data as SessionRow) : null;
}

export type SheetChange = {
  at: string;
  actor: string | null;
  character: string;
  pageId: string;
  pageTitle: string;
  type: string;
  before: unknown;
  after: unknown;
};
export type PageEvent = { at: string; pageId: string; pageTitle: string };
export type SessionReport = {
  rolls: RollEntry[];
  sheetChanges: SheetChange[];
  revelations: (PageEvent & { before: string; after: string })[];
  pagesCreated: PageEvent[];
};

type ReportJson = {
  rolls: (Omit<RollRow, "session_id" | "session_number" | "session_title" | "mine" | "secret"> & {
    created_at: string;
  })[];
  sheet_changes: {
    at: string;
    actor: string | null;
    character: string;
    page_id: string;
    page_title: string;
    type: string;
    before: unknown;
    after: unknown;
  }[];
  revelations: { at: string; page_id: string; page_title: string; before: string; after: string }[];
  pages_created: { at: string; page_id: string; page_title: string }[];
};

/** El informe de una sesión (AUDIT-06). Solo el GM: si no lo es, null. */
export async function getSessionReport(sessionId: string): Promise<SessionReport | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("get_session_report", { p_session_id: sessionId });
  if (error || !data) return null;
  const report = data as unknown as ReportJson;
  return {
    rolls: report.rolls.map((row) =>
      toRollEntry({
        ...row,
        session_id: null,
        session_number: null,
        session_title: null,
        mine: false,
        secret: false,
      }),
    ),
    sheetChanges: report.sheet_changes.map((change) => ({
      at: change.at,
      actor: change.actor,
      character: change.character,
      pageId: change.page_id,
      pageTitle: change.page_title,
      type: change.type,
      before: change.before,
      after: change.after,
    })),
    revelations: report.revelations.map((item) => ({
      at: item.at,
      pageId: item.page_id,
      pageTitle: item.page_title,
      before: item.before,
      after: item.after,
    })),
    pagesCreated: report.pages_created.map((item) => ({
      at: item.at,
      pageId: item.page_id,
      pageTitle: item.page_title,
    })),
  };
}

export type AuditFilters = {
  actor?: string | undefined;
  playthrough?: string | undefined;
  session?: string | undefined;
  page?: string | undefined;
  via?: string | undefined;
  op?: string | undefined;
  before?: number | undefined;
};
export type AuditEntry = {
  id: number;
  at: string;
  actor: string | null;
  via: string;
  /** Hecho por una IA: el nombre de la conexión (T10c). */
  agent: string | null;
  table: string;
  op: string;
  pageId: string | null;
  pageTitle: string | null;
  oldRow: unknown;
  newRow: unknown;
};

export const AUDIT_PAGE_SIZE = 50;

/** El historial del mundo con filtros (AUDIT-03). Solo el GM. */
export async function getAuditLog(
  worldId: string,
  filters: AuditFilters,
): Promise<{ entries: AuditEntry[]; hasMore: boolean }> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("get_audit_log", {
    p_world_id: worldId,
    ...(filters.actor ? { p_actor: filters.actor } : {}),
    ...(filters.playthrough ? { p_playthrough_id: filters.playthrough } : {}),
    ...(filters.session ? { p_session_id: filters.session } : {}),
    ...(filters.page ? { p_page_id: filters.page } : {}),
    ...(filters.via ? { p_via: filters.via } : {}),
    ...(filters.op ? { p_op: filters.op } : {}),
    ...(filters.before ? { p_before: filters.before } : {}),
    p_limit: AUDIT_PAGE_SIZE + 1,
  });
  const rows = data ?? [];
  return {
    entries: rows.slice(0, AUDIT_PAGE_SIZE).map((row) => ({
      id: row.id,
      at: row.at,
      actor: row.actor_name,
      via: row.via,
      agent: row.agent_name,
      table: row.table_name,
      op: row.op,
      pageId: row.page_id,
      pageTitle: row.page_title,
      oldRow: row.old_row,
      newRow: row.new_row,
    })),
    hasMore: rows.length > AUDIT_PAGE_SIZE,
  };
}

/** ¿Es la página de resumen de una sesión? Esas se abren para escribir. */
export async function isSessionSummary(pageId: string): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("is_session_summary", { p_page_id: pageId });
  return data === true;
}
