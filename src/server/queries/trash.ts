import "server-only";
import { createSupabaseServerClient } from "@/server/supabase";

/** Una campaña o una partida en la papelera del mundo (FP.3). */
export type TrashedScope = {
  kind: "campaign" | "playthrough";
  id: string;
  name: string;
  /** Solo en partidas: su campaña. */
  campaignName: string | null;
  purgeAt: string;
};

export async function getTrashedScopes(worldId: string): Promise<TrashedScope[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("list_trashed_scopes", { p_world_id: worldId });
  return (data ?? []).map((row) => ({
    kind: row.kind === "campaign" ? "campaign" : "playthrough",
    id: row.id,
    name: row.name,
    campaignName: row.campaign_name,
    purgeAt: row.purge_at,
  }));
}

/** Mis mundos en la papelera (solo los que son míos). */
export type TrashedWorld = {
  id: string;
  name: string;
  purgeAt: string;
  /** Los archivos que se van con él. */
  files: number;
  bytes: number;
};

export async function getTrashedWorlds(): Promise<TrashedWorld[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("list_trashed_worlds");
  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    purgeAt: row.purge_at,
    files: row.files,
    bytes: row.bytes,
  }));
}
