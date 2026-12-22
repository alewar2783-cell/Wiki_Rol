import type { CombatAbility } from "@/engines/combat/ability";
import type { BasicAttackKind, Combatant, StatKey } from "@/engines/combat/types";
import type { VariableResult } from "@/engines/formula/variables";
import { es } from "@/i18n/es";
import type { AbilityCost } from "@/lib/sheets/abilities";
import { type SheetView, sheetDiceNotations } from "@/lib/sheets/variables";
import { parseAbilityCombat } from "./ability-schema";
import type { CombatStatMap } from "./stat-map";

const STAT_KEYS: StatKey[] = ["v", "precision", "f", "dmg", "dmgD", "dmgM"];

/** El número de una variable de la ficha; sin valor (o oculto, o con error) es 0. */
function numberOf(variables: Record<string, VariableResult>, key: string): number {
  const result = variables[key];
  return result?.ok && typeof result.value === "number" ? result.value : 0;
}

/**
 * Una ficha ya resuelta (con sus efectos) como combatiente. Los stats son las notaciones de dado
 * de los campos que dice el mapa, con el bono de los efectos. Un campo numérico vale como un número
 * fijo; lo que falta o está vacío vale 0, para que la pelea igual se pueda simular.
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
  const written = (key: StatKey): string | null => {
    const notation = notations[map[key]];
    if (notation) return notation;
    const isNumber = sheet.fields.some((one) => one.key === map[key] && one.kind === "number");
    const result = isNumber ? variables[map[key]] : undefined;
    return result?.ok && typeof result.value === "number" ? String(result.value) : null;
  };
  const stats = Object.fromEntries(STAT_KEYS.map((key) => [key, written(key) ?? "0"])) as Record<
    StatKey,
    string
  >;

  // Las variables numéricas, para las notaciones con @ (1d20 + @mod_destreza)
  const vars: Record<string, number> = {};
  for (const [key, result] of Object.entries(variables)) {
    if (result.ok && typeof result.value === "number") vars[key] = result.value;
  }

  const attacks: BasicAttackKind[] = [];
  if (written("dmg")) attacks.push("melee");
  if (written("f")) attacks.push("unarmed");
  if (written("dmgD")) attacks.push("ranged");
  if (written("dmgM")) attacks.push("magic");
  // Sin ningún daño cargado igual pelea, a puño y con 0
  if (attacks.length === 0) attacks.push("unarmed");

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

/**
 * Las habilidades con datos de combate de una ficha. El costo es el maná (los recursos con la clave del mapa);
 * otros costos se ignoran con un aviso. Un `combat` inválido deja la habilidad afuera, también con aviso;
 * sin `combat` no es una habilidad de combate. Pura: no lee ni escribe en la base.
 */
export function combatAbilities(
  list: {
    id: string;
    name: string;
    combat?: unknown;
    costs: AbilityCost[];
    usesCurrent?: number | null;
  }[],
  manaKey: string,
): { abilities: CombatAbility[]; warnings: string[] } {
  const abilities: CombatAbility[] = [];
  const warnings: string[] = [];
  for (const item of list) {
    if (item.combat === null || item.combat === undefined) continue;
    const combat = parseAbilityCombat(item.combat);
    if (!combat) {
      warnings.push(es.combat.warnings.invalidCombat(item.name));
      continue;
    }
    let manaCost = 0;
    let ignored = false;
    for (const cost of item.costs) {
      if (cost.kind === "resource" && cost.key === manaKey) manaCost += cost.amount;
      else ignored = true;
    }
    if (ignored) warnings.push(es.combat.warnings.otherCosts(item.name));
    abilities.push({
      id: item.id,
      name: item.name,
      manaCost,
      usesLeft: item.usesCurrent ?? null,
      enabled: true,
      combat,
    });
  }
  return { abilities, warnings };
}
