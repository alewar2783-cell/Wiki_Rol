import "server-only";
import { createSupabaseServerClient } from "@/server/supabase";

// Solicitudes de conocimiento (F6.3). La base devuelve solo las mías y, de cada una, lo que
// hoy puedo ver: el título de la página o nada (la pantalla pone "???"), nunca texto oculto.

export type RequestStatus = "pending" | "approved" | "partially_approved" | "rejected";

export type MyRequest = {
  id: string;
  status: RequestStatus;
  message: string;
  gmMessage: string | null;
  createdAt: string;
  resolvedAt: string | null;
  participationLabel: string;
  /** null: hoy no ves esa página (se muestra "???"). */
  page: { id: string; title: string } | null;
  sourceSnippet: string | null;
  evidence: { id: string; title: string }[];
};

export const MAX_PENDING_REQUESTS = 5; // K-03 (la base usa el mismo número)

export async function getMyRequests(worldId: string): Promise<MyRequest[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("my_knowledge_requests", { p_world_id: worldId });
  return (data ?? []).map((row) => ({
    id: row.id,
    status: row.status,
    message: row.message,
    gmMessage: row.gm_message,
    createdAt: row.created_at,
    resolvedAt: row.resolved_at,
    participationLabel: row.participation_label,
    page: row.page_id && row.page_title ? { id: row.page_id, title: row.page_title } : null,
    sourceSnippet: row.source_snippet,
    evidence: Array.isArray(row.evidence) ? (row.evidence as { id: string; title: string }[]) : [],
  }));
}
