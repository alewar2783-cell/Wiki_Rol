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
