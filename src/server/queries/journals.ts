import "server-only";
import { createSupabaseServerClient } from "@/server/supabase";

// El diario de viaje (F6.1). Solo dice algo si la página es parte de MI diario.

export type MyJournalPage = {
  participationId: string;
  kind: "page" | "folder";
  folderId: string;
  isPublic: boolean;
};

export async function getMyJournalPage(pageId: string): Promise<MyJournalPage | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("my_journal_page", { p_page_id: pageId });
  if (!data || typeof data !== "object") return null;
  const row = data as {
    participation_id: string;
    kind: "page" | "folder";
    folder_id: string;
    is_public: boolean;
  };
  return {
    participationId: row.participation_id,
    kind: row.kind,
    folderId: row.folder_id,
    isPublic: row.is_public,
  };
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
