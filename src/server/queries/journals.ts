import "server-only";
import { readOrThrow } from "@/server/read";
import { createSupabaseServerClient } from "@/server/supabase";

// El diario de viaje (F6.1), que desde FP.5 es un cuaderno continuo y privado: cada entrada es
// una sección; su autor la comparte, si quiere, con compañeros de su partida.

export type JournalPageInfo = {
  participationId: string;
  kind: "page" | "folder";
  folderId: string;
  /** Es de quien mira (el único que escribe en él). */
  mine: boolean;
};

/** Si la página es un cuaderno o una de sus secciones (para cualquiera que la vea). */
export async function getJournalPageInfo(pageId: string): Promise<JournalPageInfo | null> {
  const supabase = await createSupabaseServerClient();
  const data = await readOrThrow(
    supabase.rpc("journal_page_info", { p_page_id: pageId }),
    "getJournalPageInfo",
  );
  if (!data || typeof data !== "object") return null;
  const row = data as {
    participation_id: string;
    kind: "page" | "folder";
    folder_id: string;
    mine: boolean;
  };
  return {
    participationId: row.participation_id,
    kind: row.kind,
    folderId: row.folder_id,
    mine: row.mine,
  };
}

export type NotebookSection = {
  id: string;
  title: string;
  createdAt: string;
  sessionTitle: string | null;
  lastWrittenAt: string;
  /** Con qué compañeros está compartida. Solo llega a su autor y al GM (si no, null). */
  sharedWith: string[] | null;
};

/** Las secciones del cuaderno que ve quien mira, en orden. */
export async function getNotebook(folderId: string): Promise<NotebookSection[]> {
  const supabase = await createSupabaseServerClient();
  const data = await readOrThrow(
    supabase.rpc("journal_notebook", { p_folder_id: folderId }),
    "getNotebook",
  );
  return (data ?? []).map((row) => ({
    id: row.id,
    title: row.title,
    createdAt: row.created_at,
    sessionTitle: row.session_title,
    lastWrittenAt: row.last_written_at,
    sharedWith: row.shared_with,
  }));
}

export type Companion = { participationId: string; characterName: string; playerName: string };

/** Con quién puede compartir el autor: los otros personajes de su partida. */
export async function getJournalCompanions(participationId: string): Promise<Companion[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("journal_companions", {
    p_participation_id: participationId,
  });
  return (data ?? []).map((row) => ({
    participationId: row.participation_id,
    characterName: row.character_name,
    playerName: row.player_name,
  }));
}

/** Con qué compañeros comparte su autor una sección (lo pide solo el autor). */
export async function getSectionSharedWith(pageId: string): Promise<string[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("pages")
    .select("visible_to, journal_participation_id")
    .eq("id", pageId)
    .maybeSingle();
  return (data?.visible_to ?? []).filter((id) => id !== data?.journal_participation_id);
}

/** Los nombres de unos personajes (para que el GM vea con quién se compartió algo). */
export async function getParticipationNames(ids: string[]): Promise<Record<string, string>> {
  if (ids.length === 0) return {};
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("participations")
    .select("id, characters(name)")
    .in("id", ids);
  return Object.fromEntries((data ?? []).map((row) => [row.id, row.characters?.name ?? "—"]));
}

/** El cuaderno del diario de una participación, si ya se abrió y quien mira lo puede ver. */
export async function getJournalFolderId(participationId: string): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("participations")
    .select("journal_page_id")
    .eq("id", participationId)
    .maybeSingle();
  return data?.journal_page_id ?? null;
}

/** Las entradas vivas del diario de una participación (para usarlas como prueba, F6.3). */
export async function getJournalEntries(
  participationId: string,
): Promise<{ id: string; title: string }[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("pages")
    .select("id, title")
    .eq("journal_participation_id", participationId)
    .eq("kind", "page") // (las borradas ya no llegan: RLS)
    .order("created_at", { ascending: false })
    .limit(50);
  return data ?? [];
}
