import "server-only";
import type { MiniCard, WorldMini } from "@/lib/sheets/minis";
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

/** Qué mira la pantalla de una mini-ficha además de la ficha: a dónde vuelve y a quién la puede asignar el GM. */
export type MiniScreenInfo = {
  ownerSheetId: string | null;
  participations: { id: string; name: string }[];
};

export async function getMiniScreenInfo(
  playthroughId: string,
  ownerParticipationId: string | null,
  isGm: boolean,
): Promise<MiniScreenInfo> {
  const supabase = await createSupabaseServerClient();
  const [owner, participations] = await Promise.all([
    ownerParticipationId
      ? supabase
          .from("character_sheets")
          .select("id")
          .eq("participation_id", ownerParticipationId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    isGm
      ? supabase
          .from("participations")
          .select("id, characters(name)")
          .eq("playthrough_id", playthroughId)
      : Promise.resolve({ data: [] }),
  ]);
  return {
    ownerSheetId: owner.data?.id ?? null,
    participations: (participations.data ?? [])
      .map((one) => ({ id: one.id, name: one.characters?.name ?? "" }))
      .filter((one) => one.name)
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
}

/** El nombre de una mini-ficha o modelo (para la pestaña del navegador); null si es un personaje o no se ve. */
export async function getMiniTitle(sheetId: string): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("character_sheets")
    .select("kind, name")
    .eq("id", sheetId)
    .maybeSingle();
  return data && data.kind !== "character" ? data.name : null;
}

/** Los personajes de cada partida del mundo (para que el GM asigne mini-fichas): por partida, ordenados por nombre. */
export async function getParticipationsByPlaythrough(
  worldId: string,
): Promise<Record<string, { id: string; name: string }[]>> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("participations")
    .select("id, playthrough_id, characters(name)")
    .eq("world_id", worldId);
  const byPlaythrough: Record<string, { id: string; name: string }[]> = {};
  for (const row of data ?? []) {
    const name = row.characters?.name;
    if (!name) continue;
    (byPlaythrough[row.playthrough_id] ??= []).push({ id: row.id, name });
  }
  for (const list of Object.values(byPlaythrough))
    list.sort((a, b) => a.name.localeCompare(b.name));
  return byPlaythrough;
}

/** Los modelos del catálogo: el GM recibe todos; un jugador, solo los públicos y su resumen. */
export async function getWorldMinis(worldId: string): Promise<WorldMini[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("get_world_minis", { p_world_id: worldId });
  return Array.isArray(data) ? (data as unknown as WorldMini[]) : [];
}
