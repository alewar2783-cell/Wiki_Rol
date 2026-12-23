"use server";

import { z } from "zod";
import { getWorldContext } from "@/server/queries/worlds";
import { createSupabaseServerClient } from "@/server/supabase";

// La campana de avisos (F6.6, NOTIF-01..04). La base arma cada aviso con lo que el usuario
// puede ver HOY: un título que ya no ve llega como null ("???") y un "nueva información" de una
// página que no ve ni llega.

export type RequestStatus = "pending" | "approved" | "partially_approved" | "rejected";

export type Notification = {
  id: string;
  kind:
    | "knowledge_request"
    | "request_resolved"
    | "revealed"
    | "note_shared"
    | "ai_proposal"
    | "ai_sheet_change"
    | "ai_change_undone";
  createdAt: string;
  read: boolean;
  requestId: string | null;
  pageId: string | null;
  /** null: no puede ver esa página ("???"). */
  pageTitle: string | null;
  who: string | null;
  status: RequestStatus | null;
};

const slug = z.string().min(1).max(100);

async function worldIdOf(worldSlug: string): Promise<string | null> {
  if (!slug.safeParse(worldSlug).success) return null;
  const world = await getWorldContext(worldSlug);
  return world?.id ?? null;
}

/** Cuántos avisos sin leer tiene el usuario en este mundo. */
export async function getUnreadCount(worldSlug: string): Promise<number> {
  const worldId = await worldIdOf(worldSlug);
  if (!worldId) return 0;
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("my_unread_notifications", { p_world_id: worldId });
  return data ?? 0;
}

/** Los últimos avisos del usuario en este mundo. */
export async function getNotifications(worldSlug: string): Promise<Notification[]> {
  const worldId = await worldIdOf(worldSlug);
  if (!worldId) return [];
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("my_notifications", { p_world_id: worldId, p_limit: 30 });
  return (data ?? []).map((row) => ({
    id: row.id,
    kind: row.kind as Notification["kind"],
    createdAt: row.created_at,
    read: row.read,
    requestId: row.request_id,
    pageId: row.page_id,
    pageTitle: row.page_title,
    who: row.who,
    status: row.status,
  }));
}

/** Marca como leídos los avisos indicados (o todos). */
export async function markNotificationsRead(worldSlug: string, ids?: string[]): Promise<void> {
  const worldId = await worldIdOf(worldSlug);
  const parsedIds = z.array(z.uuid()).max(100).optional().safeParse(ids);
  if (!worldId || !parsedIds.success) return;
  const supabase = await createSupabaseServerClient();
  await supabase.rpc("mark_notifications_read", {
    p_world_id: worldId,
    ...(parsedIds.data ? { p_ids: parsedIds.data } : {}),
  });
}
