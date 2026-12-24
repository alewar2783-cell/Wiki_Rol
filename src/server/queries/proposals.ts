import "server-only";
import { z } from "zod";
import { proposalsSchema, sheetChangesSchema } from "@/lib/agents/proposals";
import { readOrThrow } from "@/server/read";
import { createSupabaseServerClient } from "@/server/supabase";

// Lo que propuso la IA de cada uno (T10c). Quién ve qué lo decide la base.

/** Las mías en este mundo: las que esperan y las últimas que decidí. */
export async function getMyProposals(worldId: string) {
  const supabase = await createSupabaseServerClient();
  return proposalsSchema.parse(
    await readOrThrow(supabase.rpc("my_proposals", { p_world_id: worldId }), "getMyProposals"),
  );
}

/** Los cambios de una IA que un jugador aprobó en su ficha (solo el GM). */
export async function getAiSheetChanges(worldId: string) {
  const supabase = await createSupabaseServerClient();
  return sheetChangesSchema.parse(
    await readOrThrow(
      supabase.rpc("ai_sheet_changes", { p_world_id: worldId }),
      "getAiSheetChanges",
    ),
  );
}

/** Cuántas esperan en esa ficha o, sin ella, en el diario. Si falla, no hay cartel: la ficha se abre igual. */
export async function countPendingProposals(worldId: string, sheetId?: string): Promise<number> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("my_pending_proposals", {
    p_world_id: worldId,
    ...(sheetId ? { p_sheet_id: sheetId } : {}),
  });
  if (error) console.error("countPendingProposals", error.code);
  return data ?? 0;
}

const pageState = z.object({ pending: z.number(), unreviewed: z.boolean() });

/** Una página de la wiki, para el GM: cuántas propuestas la esperan y si falta revisar algo de la IA. Si falla, no hay cartel. */
export async function getAiPageState(pageId: string) {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("ai_page_state", { p_page_id: pageId });
  if (error) console.error("getAiPageState", error.code);
  return pageState.safeParse(data).data ?? { pending: 0, unreviewed: false };
}
