import type { Rng } from "../dice/roll-die";
import type { Combatant } from "./types";

// Combatientes de prueba compartidos por los tests del motor.

const base = {
  vars: {},
  mana: 0,
  manaMax: 0,
  personality: "balanced",
  farOrReady: false,
  canSurrender: false,
} as const;

/** Rápida y frágil: V 1d30, arma ligera y arco. */
export const lyra: Combatant = {
  ...base,
  id: "lyra",
  name: "Lyra",
  side: 0,
  stats: { v: "1d30", dmg: "1d8", f: "1d4", precision: "1d20", dmgD: "1d10", dmgM: "" },
  hp: 20,
  hpMax: 20,
  attacks: ["melee", "ranged"],
  abilities: [],
};

/** Lento y duro: V 1d10, golpes de 3d10. */
export const ogro: Combatant = {
  ...base,
  id: "ogro",
  name: "Ogro",
  side: 1,
  stats: { v: "1d10", dmg: "3d10", f: "2d8", precision: "", dmgD: "", dmgM: "" },
  hp: 40,
  hpMax: 40,
  attacks: ["melee"],
  abilities: [],
};

/** Un aliado chico de Lyra: poca vida y golpes flojos. */
export const lobo: Combatant = {
  ...base,
  id: "lobo",
  name: "Lobo",
  side: 0,
  stats: { v: "1d12", dmg: "1d6", f: "", precision: "", dmgD: "", dmgM: "" },
  hp: 12,
  hpMax: 12,
  attacks: ["melee"],
  abilities: [],
};

/** Un aliado de Lyra duro de verdad: mucha vida y golpes fuertes. */
export const tanque: Combatant = {
  ...base,
  id: "tanque",
  name: "Tanque",
  side: 0,
  stats: { v: "1d14", dmg: "4d10", f: "2d10", precision: "", dmgD: "", dmgM: "" },
  hp: 60,
  hpMax: 60,
  attacks: ["melee"],
  abilities: [],
};

/** Un azar de secuencia fija: devuelve los valores en orden y después repite el último. */
export function sequenceRng(values: number[]): Rng {
  let i = 0;
  return () => values[Math.min(i++, values.length - 1)] as number;
}
