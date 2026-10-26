import "server-only";
import type { RawChange } from "@/lib/history/summary";
import { createSupabaseServerClient } from "@/server/supabase";

/** Un punto de guardado de la página, con sus cambios respecto al anterior. */
export type SavePoint = {
  id: string;
  label: string | null;
  kind: "checkpoint" | "restore";
  createdAt: string;
  actor: string | null;
  changes: RawChange[];
};

export type PageHistory = {
  hasUnsaved: boolean;
  points: SavePoint[];
};

/** Historial de una página (AUDIT-04). Solo el GM: el "antes/después" puede tener secretos. */
export async function getPageHistory(pageId: string): Promise<PageHistory> {
  const supabase = await createSupabaseServerClient();
  const [history, unsaved] = await Promise.all([
    supabase.rpc("get_page_history", { p_page_id: pageId }),
    supabase.rpc("page_has_unsaved_changes", { p_page_id: pageId }),
  ]);
  const rows = Array.isArray(history.data) ? (history.data as Record<string, unknown>[]) : [];
  return {
    hasUnsaved: unsaved.data === true,
    points: rows.map((row) => ({
      id: String(row.id),
      label: typeof row.label === "string" ? row.label : null,
      kind: row.kind === "restore" ? "restore" : "checkpoint",
      createdAt: String(row.created_at),
      actor: typeof row.actor === "string" ? row.actor : null,
      changes: Array.isArray(row.changes) ? (row.changes as RawChange[]) : [],
    })),
  };
}
