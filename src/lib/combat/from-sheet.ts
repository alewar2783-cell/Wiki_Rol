import type { BasicAttackKind, Combatant, StatKey } from "@/engines/combat/types";
import type { VariableResult } from "@/engines/formula/variables";
import { type SheetView, sheetDiceNotations } from "@/lib/sheets/variables";
import type { CombatStatMap } from "./stat-map";

const STAT_KEYS: StatKey[] = ["v", "precision", "f", "dmg", "dmgD", "dmgM"];

/** El número de una variable de la ficha; sin valor (o oculto, o con error) es 0. */
function numberOf(variables: Record<string, VariableResult>, key: string): number {
  const result = variables[key];
  return result?.ok && typeof result.value === "number" ? result.value : 0;
}

/**
 * Una ficha ya resuelta (con sus efectos) como combatiente. Los stats son las notaciones de dado
 * de los campos que dice el mapa, con el bono de los efectos; si la ficha no tiene ese campo, vacío.
 * Pura: no lee ni escribe en la base.
 */
export function combatantFromSheet(input: {
  id: string;
  side: number;
  sheet: SheetView;
  variables: Record<string, VariableResult>;
  diceBonus: Record<string, number>;
  map: CombatStatMap;
}): Combatant {
  const { id, side, sheet, variables, diceBonus, map } = input;
  const notations = sheetDiceNotations(sheet.fields, diceBonus);
  const stats = Object.fromEntries(
    STAT_KEYS.map((key) => [key, notations[map[key]] ?? ""]),
  ) as Record<StatKey, string>;

  // Las variables numéricas, para las notaciones con @ (1d20 + @mod_destreza)
  const vars: Record<string, number> = {};
  for (const [key, result] of Object.entries(variables)) {
    if (result.ok && typeof result.value === "number") vars[key] = result.value;
  }

  const attacks: BasicAttackKind[] = [];
  if (stats.dmg) attacks.push("melee");
  if (stats.f) attacks.push("unarmed");
  if (stats.precision && stats.dmgD) attacks.push("ranged");
  if (stats.dmgM) attacks.push("magic");

  return {
    id,
    name: sheet.mini?.name ?? sheet.character.name,
    side,
    stats,
    vars,
    hp: numberOf(variables, map.hp),
    hpMax: numberOf(variables, `${map.hp}_max`),
    mana: numberOf(variables, map.mana),
    manaMax: numberOf(variables, `${map.mana}_max`),
    attacks,
    abilities: [],
    personality: "balanced",
    farOrReady: false,
    canSurrender: true,
  };
}
