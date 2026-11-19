// Tipos compartidos del simulador de combates (motor puro, sin base de datos).

export type StatKey = "v" | "precision" | "f" | "dmg" | "dmgD" | "dmgM";

export type BasicAttackKind = "melee" | "unarmed" | "ranged" | "magic";

export type Personality = "cautious" | "balanced" | "reckless" | "berserker";

export type Defense = "dodge" | "block" | "deflect" | "counter";

export const ALL_DEFENSES: Defense[] = ["dodge", "block", "deflect", "counter"];

export type Combatant = {
  id: string;
  name: string;
  side: number;
  stats: Record<StatKey, string>;
  vars: Record<string, number>;
  hp: number;
  hpMax: number;
  mana: number;
  manaMax: number;
  attacks: BasicAttackKind[];
  personality: Personality;
  farOrReady: boolean;
  canSurrender: boolean;
};

/** Qué stat de velocidad y de daño usa cada ataque básico. */
export const ATTACK_STATS: Record<BasicAttackKind, { speed: StatKey; damage: StatKey }> = {
  melee: { speed: "v", damage: "dmg" },
  unarmed: { speed: "v", damage: "f" },
  ranged: { speed: "precision", damage: "dmgD" },
  magic: { speed: "v", damage: "dmgM" },
};

/** Con qué stat de daño defiende: DMG si tiene arma (ataque cuerpo a cuerpo), si no F. */
export function defenseDamageStat(c: Combatant): StatKey {
  return c.attacks.includes("melee") ? "dmg" : "f";
}
