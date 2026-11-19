"use server";

import { z } from "zod";
import type { Combatant } from "@/engines/combat/types";
import { es } from "@/i18n/es";
import { combatantFromSheet } from "@/lib/combat/from-sheet";
import type { AbilitySummary, SheetAbility } from "@/lib/sheets/abilities";
import { resolveSheetEffects } from "@/lib/sheets/effects";
import { getSheetAbilities } from "@/server/queries/abilities";
import { getWorldCombatSettings } from "@/server/queries/combat";
import { getSheetEffects } from "@/server/queries/effects";
import { getSheetInventory } from "@/server/queries/inventory";
import { getSheet, getSheetLockedVariables } from "@/server/queries/sheets";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";
import { createSupabaseServerClient } from "@/server/supabase";

// Ajustes → Combate. Quién puede cambiarlo lo decide la base de datos; aquí solo se validan los datos.

export type CombatOutcome = { ok: true } | { ok: false; error: string };

// Vacío (o solo espacios) = «usar el de fábrica»: la acción lo quita antes de guardar
const fieldKey = z
  .string()
  .trim()
  .regex(/^([a-z0-9_]{1,40})?$/);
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
  const { worldSlug, system } = parsed.data;
  // Sin las claves vacías: guardar {} deja los campos de fábrica (effectiveStatMap)
  const statMap = Object.fromEntries(Object.entries(parsed.data.statMap).filter(([, v]) => v));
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

const loadInput = z.object({ worldSlug: z.string().min(1).max(100), sheetId: z.uuid() });

/**
 * Una ficha del mundo como combatiente (sin id ni bando: los pone el simulador). Solo el GM.
 * Solo lee: el simulador nunca escribe en la base.
 */
export async function loadCombatant(
  raw: z.input<typeof loadInput>,
): Promise<{ ok: true; combatant: Omit<Combatant, "id" | "side"> } | { ok: false; error: string }> {
  const parsed = loadInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: es.sheets.errors.invalid };
  const { worldSlug, sheetId } = parsed.data;
  const world = await getWorldContext(worldSlug);
  if (!world || world.myRole !== "gm") return { ok: false, error: es.combat.errors.onlyGm };
  // Defensa en profundidad: sin Rolleandou elegido no hay simulador (la pantalla ya lo exige)
  const settings = await getWorldCombatSettings(world.id);
  if (settings.system !== "rolleandou") return { ok: false, error: es.combat.errors.notEnabled };
  const [sheet, locked, inventory, effects, abilities] = await Promise.all([
    getSheet(sheetId),
    getSheetLockedVariables(sheetId),
    getSheetInventory(sheetId),
    getSheetEffects(sheetId),
    getSheetAbilities(sheetId),
  ]);
  if (!sheet || sheet.worldId !== world.id) return { ok: false, error: es.combat.errors.noSheet };
  const abilityList: (AbilitySummary | SheetAbility)[] = abilities?.abilities ?? [];
  // Los números ya con los efectos de lo equipado y de las habilidades prendidas, como en la ficha
  const { variables, diceBonus } = resolveSheetEffects(
    sheet.fields,
    locked,
    effects,
    inventory?.items ?? [],
    // (el GM recibe siempre las completas; el resumen de un compañero no trae isActive)
    abilityList.flatMap((ability) =>
      "isActive" in ability ? [{ id: ability.id, isActive: ability.isActive }] : [],
    ),
  );
  const { id, side, ...combatant } = combatantFromSheet({
    id: "",
    side: 0,
    sheet,
    variables,
    diceBonus,
    map: settings.statMap,
  });
  // (id y side son de relleno: los pone el simulador al armar los bandos)
  void id;
  void side;
  return { ok: true, combatant };
}
