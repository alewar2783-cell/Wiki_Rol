import "server-only";
import type { MiniCard } from "@/lib/sheets/minis";
import { createSupabaseServerClient } from "@/server/supabase";

/** Las mini-fichas de un personaje, según quién mira (vacío si no las puede ver). */
export async function getOwnedMinis(
  sheetId: string,
  asParticipation?: string,
): Promise<MiniCard[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("get_owned_minis", {
    p_sheet_id: sheetId,
    ...(asParticipation ? { p_as_participation: asParticipation } : {}),
  });
  return Array.isArray(data) ? (data as unknown as MiniCard[]) : [];
}

/** Todas las mini-fichas de una partida, asignadas y sueltas (solo el GM; para los demás, vacío). */
export async function getPlaythroughMinis(playthroughId: string): Promise<MiniCard[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("get_playthrough_minis", { p_playthrough_id: playthroughId });
  return Array.isArray(data) ? (data as unknown as MiniCard[]) : [];
}

export type MiniTemplateOption = { id: string; name: string; preset: string | null };

/** Los moldes de mini-ficha del mundo (solo el GM los ve; para los demás, vacío). */
export async function getMiniTemplates(worldId: string): Promise<MiniTemplateOption[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("sheet_templates")
    .select("id, name, preset")
    .eq("world_id", worldId)
    .eq("kind", "mini")
    .order("name");
  return data ?? [];
}
