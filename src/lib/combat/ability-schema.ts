import { z } from "zod";

import type { AbilityCombat } from "@/engines/combat/ability";
import { parseFormula } from "@/engines/formula/parse";

// El esquema (estricto) de la parte de combate de una habilidad.

const MAX_JSON_LENGTH = 8000;

function formula(dice: boolean) {
  return z
    .string()
    .min(1)
    .max(200)
    .refine((text) => parseFormula(text, { dice }).ok);
}

const statKey = z.enum(["v", "precision", "f", "dmg", "dmgD", "dmgM"]);

const modSchema = z.strictObject({
  stat: statKey,
  op: z.enum(["flat", "percent"]),
  value: formula(false),
  appliesTo: z.enum(["roll", "max", "both"]),
  turns: z.number().int().min(1).max(99).nullable(),
});

const bodyShape = {
  modifiers: z.array(modSchema).max(6),
  damagePerTurn: formula(true).nullable(),
};

const label = z.string().min(1).max(40);
const chance = z.number().int().min(1).max(100);
const pick = z.enum(["random", "attacker"]);

// Un solo nivel de `then`: las opciones de segundo nivel solo admiten `then` vacío.
const leafOption = z.strictObject({ label, ...bodyShape, then: z.tuple([]).default([]) });
const leafRoll = z.strictObject({ chance, pick, options: z.array(leafOption).min(1).max(8) });
const option = z.strictObject({
  label,
  ...bodyShape,
  then: z.array(leafRoll).max(5),
});
const roll = z.strictObject({ chance, pick, options: z.array(option).min(1).max(8) });

const concentration = z.strictObject({ chance }).nullable();

export const abilityCombatSchema = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("attack"),
    target: z.literal("enemy"),
    attack: z.enum(["melee", "unarmed", "ranged", "magic"]),
    damageMult: formula(false),
    critBonus: z.number().int().min(0).max(100),
    concentration,
    onHit: z.array(roll).max(5),
  }),
  z.strictObject({
    type: z.literal("buff"),
    target: z.enum(["self", "ally"]),
    concentration,
    modifiers: z.array(modSchema).max(6),
  }),
]);

/** Valida la parte de combate; null si no cumple el esquema (o es demasiado larga). */
export function parseAbilityCombat(raw: unknown): AbilityCombat | null {
  try {
    if (JSON.stringify(raw).length > MAX_JSON_LENGTH) return null;
  } catch {
    return null;
  }
  const result = abilityCombatSchema.safeParse(raw);
  return result.success ? result.data : null;
}
