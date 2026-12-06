import type { BasicAttackKind, StatKey } from "./types";

// Las habilidades de combate: datos puros que el motor entiende (sin base de datos ni React).

/** Un cambio a una stat: fijo o en %, sobre la tirada, el máximo del dado o los dos. `turns` null = toda la pelea. */
export type CombatStatMod = {
  stat: StatKey;
  op: "flat" | "percent";
  value: string;
  appliesTo: "roll" | "max" | "both";
  turns: number | null;
};

export type EffectBody = { modifiers: CombatStatMod[]; damagePerTurn: string | null };

export type EffectOption = EffectBody & { label: string; then: EffectRoll[] };

/** Una tirada de efecto: `chance` 1..100; elige una opción al azar o la que prefiera el atacante. */
export type EffectRoll = { chance: number; pick: "random" | "attacker"; options: EffectOption[] };

export type AbilityCombat =
  | {
      type: "attack";
      target: "enemy";
      attack: BasicAttackKind;
      damageMult: string;
      critBonus: number;
      concentration: { chance: number } | null;
      onHit: EffectRoll[];
    }
  | {
      type: "buff";
      target: "self" | "ally"; // "ally" incluye a uno mismo
      concentration: { chance: number } | null;
      modifiers: CombatStatMod[];
    };

export type CombatAbility = {
  id: string;
  name: string;
  manaCost: number;
  usesLeft: number | null;
  enabled: boolean;
  combat: AbilityCombat;
};
