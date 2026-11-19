"use server";

import { z } from "zod";
import { es } from "@/i18n/es";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";
import { createSupabaseServerClient } from "@/server/supabase";

// Ajustes → Combate. Quién puede cambiarlo lo decide la base de datos; aquí solo se validan los datos.

export type CombatOutcome = { ok: true } | { ok: false; error: string };

const fieldKey = z.string().regex(/^[a-z0-9_]{1,40}$/);
const settingsInput = z.object({
  worldSlug: z.string().min(1).max(100),
  system: z.enum(["none", "rolleandou"]),
  statMap: z.strictObject({
    v: fieldKey.optional(),
    precision: fieldKey.optional(),
    f: fieldKey.optional(),
    dmg: fieldKey.optional(),
    dmgD: fieldKey.optional(),
    dmgM: fieldKey.optional(),
    hp: fieldKey.optional(),
    mana: fieldKey.optional(),
  }),
});

/** Cambia el sistema de combate del mundo y el campo de la ficha de cada stat. Solo el GM. */
export async function setCombatSettings(
  raw: z.input<typeof settingsInput>,
): Promise<CombatOutcome> {
  const parsed = settingsInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: es.sheets.errors.invalid };
  const { worldSlug, system, statMap } = parsed.data;
  const world = await getWorldContext(worldSlug);
  if (!world) return { ok: false, error: es.sheets.errors.notYours };
  if (await getViewAs(world)) return { ok: false, error: es.dice.errors.viewAs };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("set_world_combat_settings", {
    p_world_id: world.id,
    p_system: system,
    p_stat_map: statMap,
  });
  if (!error) return { ok: true };
  if (error.code === "42501") return { ok: false, error: es.sheets.errors.notYours };
  if (error.code === "22023") return { ok: false, error: es.sheets.errors.invalid };
  return { ok: false, error: es.sheets.errors.generic };
}
