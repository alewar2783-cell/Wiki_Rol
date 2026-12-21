"use server";

import { z } from "zod";
import { es } from "@/i18n/es";
import { diffAgainst } from "@/lib/theme/merge";
import { markPreset, PRESET_MAX, storableFonts } from "@/lib/theme/resolve";
import { FACTORY_THEME } from "@/lib/theme/defaults";
import { THEME_PRESETS } from "@/lib/theme/presets";
import { parseTheme, type Theme } from "@/lib/theme/schema";
import { getResolvedTheme } from "@/server/queries/theme";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";
import { createSupabaseServerClient } from "@/server/supabase";

// Guardar temas (F7). Quién puede lo decide la base de datos (save_theme: solo el GM, y valida todo); aquí se prepara lo
// que se manda: el tema se vuelve a validar y, en una campaña, se guarda solo lo que cambia respecto del mundo.

export type ThemeOutcome = { ok: true } | { ok: false; error: string };

const failure = (error: string): ThemeOutcome => ({ ok: false, error });

function dbFailure(code: string | undefined): ThemeOutcome {
  if (code === "42501") return failure(es.theme.errors.onlyGm);
  if (code === "22023" || code === "23514") return failure(es.theme.errors.invalid);
  return failure(es.theme.errors.generic);
}

function write(result: { error: { code?: string } | null }): ThemeOutcome {
  return result.error ? dbFailure(result.error.code) : { ok: true };
}

const worldSlug = z.string().min(1).max(100);
const saveInput = z.object({
  worldSlug,
  campaignId: z.uuid().nullable(),
  theme: z.unknown(),
  preset: z.string().max(PRESET_MAX).nullable().optional(),
});
const resetInput = z.object({ worldSlug, campaignId: z.uuid() });

/** El GM guarda el tema del mundo (campaignId nulo) o el de una campaña. */
export async function saveTheme(raw: z.input<typeof saveInput>): Promise<ThemeOutcome> {
  const parsed = saveInput.safeParse(raw);
  if (!parsed.success) return failure(es.theme.errors.invalid);
  const theme = parseTheme(parsed.data.theme);
  if (!theme) return failure(es.theme.errors.invalid);

  const world = await getWorldContext(parsed.data.worldSlug);
  if (!world) return failure(es.theme.errors.onlyGm);
  if (await getViewAs(world)) return failure(es.dice.errors.viewAs);

  const supabase = await createSupabaseServerClient();
  const { campaignId, preset } = parsed.data;
  if (campaignId === null) {
    const fonts = storableFonts(theme.fonts, FACTORY_THEME.fonts);
    if (!fonts) return failure(es.theme.errors.appFont);
    return write(
      await supabase.rpc("save_theme", {
        p_world_id: world.id,
        // los tipos generados no admiten nulo en un argumento sin valor por defecto, y la función sí
        p_campaign_id: null as unknown as string,
        p_colors: theme.colors,
        p_fonts: fonts,
        p_shape: theme.shape,
        p_background: theme.background,
        p_preset: markPreset(preset),
      }),
    );
  }

  // Una campaña guarda solo lo que cambia respecto del tema del mundo; sin cambios, vuelve a heredar todo
  const base: Theme = await getResolvedTheme(world.id, null);
  const diff = diffAgainst(base, theme);
  if (Object.keys(diff).length === 0) {
    return write(
      await supabase.rpc("reset_campaign_theme", {
        p_world_id: world.id,
        p_campaign_id: campaignId,
      }),
    );
  }
  const fonts = storableFonts(diff.fonts ?? {}, base.fonts);
  if (!fonts) return failure(es.theme.errors.appFont);
  return write(
    await supabase.rpc("save_theme", {
      p_world_id: world.id,
      p_campaign_id: campaignId,
      p_colors: diff.colors ?? {},
      p_fonts: fonts,
      p_shape: diff.shape ?? {},
      p_background: diff.background ?? {},
      p_preset: markPreset(preset),
    }),
  );
}

/** «Volver a heredar todo»: borra el tema de esa campaña. */
export async function resetCampaignTheme(raw: z.input<typeof resetInput>): Promise<ThemeOutcome> {
  const parsed = resetInput.safeParse(raw);
  if (!parsed.success) return failure(es.theme.errors.invalid);
  const world = await getWorldContext(parsed.data.worldSlug);
  if (!world) return failure(es.theme.errors.onlyGm);
  if (await getViewAs(world)) return failure(es.dice.errors.viewAs);
  const supabase = await createSupabaseServerClient();
  return write(
    await supabase.rpc("reset_campaign_theme", {
      p_world_id: world.id,
      p_campaign_id: parsed.data.campaignId,
    }),
  );
}

/** El interruptor personal: usar siempre el aspecto estándar (apagado) o los temas de los mundos (encendido). */
export async function setUseWorldThemes(raw: { enabled: boolean }): Promise<ThemeOutcome> {
  const parsed = z.object({ enabled: z.boolean() }).safeParse(raw);
  if (!parsed.success) return failure(es.theme.errors.invalid);
  const supabase = await createSupabaseServerClient();
  return write(await supabase.rpc("set_use_world_themes", { p_enabled: parsed.data.enabled }));
}

/** «Tu tema»: el estilo listo con que la persona ve todo cuando apaga los temas de los mundos (nulo: el estándar). */
export async function setPersonalTheme(raw: { preset: string | null }): Promise<ThemeOutcome> {
  const ids = THEME_PRESETS.map((preset) => preset.id);
  const parsed = z
    .object({
      preset: z
        .string()
        .refine((id) => ids.includes(id))
        .nullable(),
    })
    .safeParse(raw);
  if (!parsed.success) return failure(es.theme.errors.invalid);
  const supabase = await createSupabaseServerClient();
  return write(await supabase.rpc("set_personal_theme", { p_preset: parsed.data.preset ?? "" }));
}
