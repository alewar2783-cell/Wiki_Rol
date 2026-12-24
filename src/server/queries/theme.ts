import "server-only";
import { diffAgainst } from "@/lib/theme/merge";
import { resolveTheme } from "@/lib/theme/resolve";
import type { Theme, ThemeDiff } from "@/lib/theme/schema";
import { readOrThrow } from "@/server/read";
import { getSessionUser } from "@/server/session";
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

/**
 * El tema que se dibuja: fábrica ← mundo ← campaña. Lo guardado que no valida se descarta. `strict`: si la base falla, lanza
 * en vez de dar el de fábrica (la copia sin internet).
 */
export async function getResolvedTheme(
  worldId: string,
  campaignId: string | null,
  { strict = false }: { strict?: boolean } = {},
): Promise<Theme> {
  const supabase = await createSupabaseServerClient();
  const filter = campaignId
    ? `campaign_id.is.null,campaign_id.eq.${campaignId}`
    : "campaign_id.is.null";
  const read = supabase
    .from("themes")
    .select("campaign_id, colors, fonts, shape, background, preset")
    .eq("world_id", worldId)
    .or(filter);
  const data = strict ? await readOrThrow(read, "getResolvedTheme") : (await read).data;
  const rows = (data ?? []).filter(
    (row) => row.campaign_id === null || row.campaign_id === campaignId,
  );
  const of = (id: string | null) => rows.find((one) => one.campaign_id === id) ?? null;
  return resolveTheme(of(null), campaignId ? of(campaignId) : null);
}

/**
 * Lo que necesita el editor del GM: el tema del mundo y, de cada campaña (sin las borradas), lo que cambia respecto de él.
 * Una campaña sin tema propio trae un diferencial vacío.
 */
export async function getThemeAdmin(
  worldId: string,
): Promise<{ base: Theme; campaigns: { id: string; name: string; diff: ThemeDiff }[] }> {
  const supabase = await createSupabaseServerClient();
  const [campaignsResult, themesResult] = await Promise.all([
    supabase
      .from("campaigns")
      .select("id, name")
      .eq("world_id", worldId)
      .is("deleted_at", null)
      .order("position"),
    supabase
      .from("themes")
      .select("campaign_id, colors, fonts, shape, background, preset")
      .eq("world_id", worldId),
  ]);
  const rows = themesResult.data ?? [];
  const worldRow = rows.find((row) => row.campaign_id === null) ?? null;
  const base = resolveTheme(worldRow, null);
  // Lo que cada campaña cambia respecto de lo que se ve hoy en el mundo (una guardada antes del rediseño pudo heredar de
  // la fábrica vieja: ahí aparece como cambio propio, que es lo que es)
  const diffs = new Map(
    rows
      .filter((row) => row.campaign_id !== null)
      .map((row) => [row.campaign_id, diffAgainst(base, resolveTheme(worldRow, row))]),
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
  return (await getThemePrefs()).useWorldThemes;
}

/** Las dos preferencias de tema de la persona: ver el de cada mundo y, si no, cuál es el suyo (nulo: el estándar). */
export async function getThemePrefs(): Promise<{
  useWorldThemes: boolean;
  personalTheme: string | null;
}> {
  const supabase = await createSupabaseServerClient();
  const user = await getSessionUser();
  if (!user) return { useWorldThemes: true, personalTheme: null };
  const { data } = await supabase
    .from("profiles")
    .select("use_world_themes, personal_theme")
    .eq("id", user.id)
    .maybeSingle();
  return {
    useWorldThemes: data?.use_world_themes ?? true,
    personalTheme: data?.personal_theme ?? null,
  };
}
