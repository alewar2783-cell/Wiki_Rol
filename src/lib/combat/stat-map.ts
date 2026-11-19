import type { StatKey } from "@/engines/combat/types";

/** Qué se lee de la ficha: los seis stats del motor, más la vida y el maná. */
export type CombatStatKey = StatKey | "hp" | "mana";
/** Para cada stat, la clave del campo de la ficha de donde sale. */
export type CombatStatMap = Record<CombatStatKey, string>;

/** Las claves de los campos de Rolleandou, si el GM no cambió ninguna. */
export const ROLLEANDOU_DEFAULT_MAP: CombatStatMap = {
  v: "velocidad",
  precision: "precision",
  f: "fuerza",
  dmg: "dano",
  dmgD: "dano_distancia",
  dmgM: "dano_magico",
  hp: "vida",
  mana: "mana",
};

/** Lo que el GM guardó, encima del de fábrica. */
export function effectiveStatMap(saved: Partial<CombatStatMap>): CombatStatMap {
  return { ...ROLLEANDOU_DEFAULT_MAP, ...saved };
}
