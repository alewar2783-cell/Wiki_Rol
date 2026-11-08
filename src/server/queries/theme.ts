import "server-only";
import { FACTORY_THEME } from "@/lib/theme/defaults";
import { mergeTheme } from "@/lib/theme/merge";
import { parseThemeDiff, type Theme, type ThemeDiff } from "@/lib/theme/schema";
import { createSupabaseServerClient } from "@/server/supabase";
import type { WorldContext } from "@/server/queries/worlds";

// Qué tema ve cada persona (THEME-01b): el del mundo con encima lo que cambia la campaña del contexto.

/**
 * La campaña del contexto: la de la participación que se está viendo («Ver como…»), la de la participación activa de un
 * jugador o la de la partida en curso del GM. Sin ninguna de ellas (GM sin partida en curso), solo el tema del mundo.
 */
export async function getThemeCampaignId(
  world: WorldContext,
  viewAs: { id: string } | null,
): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  const participationId =
    viewAs?.id ?? (world.myRole === "gm" ? null : world.activeParticipationId);
  if (participationId) {
    const { data } = await supabase
      .from("participations")
      .select("playthroughs(campaign_id)")
      .eq("id", participationId)
      .eq("world_id", world.id)
      .maybeSingle();
    return data?.playthroughs?.campaign_id ?? null;
  }
  if (world.currentPlaythrough) {
    const { data } = await supabase
      .from("playthroughs")
      .select("campaign_id")
      .eq("id", world.currentPlaythrough.id)
      .maybeSingle();
    return data?.campaign_id ?? null;
  }
  return null;
}

/** El tema que se dibuja: fábrica ← mundo ← campaña. Lo guardado que no valida se descarta. */
export async function getResolvedTheme(worldId: string, campaignId: string | null): Promise<Theme> {
  const supabase = await createSupabaseServerClient();
  const filter = campaignId
    ? `campaign_id.is.null,campaign_id.eq.${campaignId}`
    : "campaign_id.is.null";
  const { data } = await supabase
    .from("themes")
    .select("campaign_id, colors, fonts, shape, background")
    .eq("world_id", worldId)
    .or(filter);
  const rows = (data ?? []).filter(
    (row) => row.campaign_id === null || row.campaign_id === campaignId,
  );
  const of = (id: string | null) => {
    const row = rows.find((one) => one.campaign_id === id);
    return row
      ? parseThemeDiff({
          colors: row.colors,
          fonts: row.fonts,
          shape: row.shape,
          background: row.background,
        })
      : {};
  };
  const world = mergeTheme(FACTORY_THEME, of(null));
  return campaignId ? mergeTheme(world, of(campaignId)) : world;
}

/**
 * Lo que necesita el editor del GM: el tema del mundo y, de cada campaña (sin las borradas), lo que cambia respecto de él.
 * Una campaña sin tema propio trae un diferencial vacío.
 */
export async function getThemeAdmin(
  worldId: string,
): Promise<{ base: Theme; campaigns: { id: string; name: string; diff: ThemeDiff }[] }> {
  const supabase = await createSupabaseServerClient();
  const [base, campaignsResult, themesResult] = await Promise.all([
    getResolvedTheme(worldId, null),
    supabase
      .from("campaigns")
      .select("id, name")
      .eq("world_id", worldId)
      .is("deleted_at", null)
      .order("position"),
    supabase
      .from("themes")
      .select("campaign_id, colors, fonts, shape, background")
      .eq("world_id", worldId)
      .not("campaign_id", "is", null),
  ]);
  const diffs = new Map(
    (themesResult.data ?? []).map((row) => [
      row.campaign_id,
      parseThemeDiff({
        colors: row.colors,
        fonts: row.fonts,
        shape: row.shape,
        background: row.background,
      }),
    ]),
  );
  return {
    base,
    campaigns: (campaignsResult.data ?? []).map((campaign) => ({
      id: campaign.id,
      name: campaign.name,
      diff: diffs.get(campaign.id) ?? {},
    })),
  };
}

/** ¿La persona quiere ver los temas de los mundos? (su interruptor personal; por defecto sí) */
export async function getUseWorldThemes(): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return true;
  const { data } = await supabase
    .from("profiles")
    .select("use_world_themes")
    .eq("id", user.id)
    .maybeSingle();
  return data?.use_world_themes ?? true;
}
