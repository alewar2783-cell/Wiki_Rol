import { z } from "zod";
import { MAX_COMBATANTS, MAX_SIDES } from "@/engines/combat/rolleandou/fight";
import { abilityCombatSchema } from "./ability-schema";

// Las peleas guardadas viven solo en este navegador (localStorage), separadas por mundo y por usuario.
// Lo que se lee de ahí no es de fiar: se valida y lo que no cumple se descarta.

export const SAVED_PREFIX = "wiki:sim:v1:";
export const MAX_SAVED = 30;
export const MAX_NAME = 60;

export const savedKey = (worldId: string, userId: string) => `${SAVED_PREFIX}${worldId}:${userId}`;

const num = z.number().min(-1e6).max(1e6);
const dice = z.string().max(200);
const id = z.string().min(1).max(100);
const adjust = z.object({
  rollFlat: num,
  rollPct: num,
  maxFlat: num,
  maxPct: num,
  bothFlat: num,
  bothPct: num,
});

export const combatantSchema = z.object({
  id,
  name: z.string().max(100),
  side: z.number().int().min(0),
  stats: z.object({ v: dice, precision: dice, f: dice, dmg: dice, dmgD: dice, dmgM: dice }),
  mods: z
    .object({
      v: adjust.optional(),
      precision: adjust.optional(),
      f: adjust.optional(),
      dmg: adjust.optional(),
      dmgD: adjust.optional(),
      dmgM: adjust.optional(),
    })
    .optional(),
  vars: z.record(z.string(), num),
  hp: num,
  hpMax: num,
  mana: num,
  manaMax: num,
  attacks: z.array(z.enum(["melee", "unarmed", "ranged", "magic"])).max(4),
  abilities: z
    .array(
      z.object({
        id,
        name: z.string().max(200),
        manaCost: num,
        usesLeft: num.nullable(),
        enabled: z.boolean(),
        combat: abilityCombatSchema,
      }),
    )
    .max(50),
  personality: z.enum(["cautious", "balanced", "reckless", "berserker"]),
  farOrReady: z.boolean(),
  canSurrender: z.boolean(),
});

const setupSchema = z
  .object({
    sides: z
      .array(
        z.object({
          id,
          name: z.string().max(40),
          combatants: z.array(combatantSchema).max(MAX_COMBATANTS),
        }),
      )
      .min(1)
      .max(MAX_SIDES),
  })
  .refine((setup) => {
    const ids = setup.sides.flatMap((s) => s.combatants.map((c) => c.id));
    return ids.length <= MAX_COMBATANTS && new Set(ids).size === ids.length;
  });

const savedSchema = z.object({
  id,
  name: z.string().min(1).max(MAX_NAME),
  savedAt: z.number().int().min(0).max(8.64e15),
  /** La semilla de la pelea, para repetirla tal cual; null si se guardó solo el armado. */
  seed: z.number().int().min(0).max(0xffffffff).nullable(),
  /** El titular del resultado («Gana …»), si se guardó una pelea. */
  result: z.string().max(200).nullable(),
  setup: setupSchema,
});

export type SavedFight = z.infer<typeof savedSchema>;

/** Las peleas válidas de lo que haya guardado; nunca tira. */
export function parseSaved(raw: string | null): SavedFight[] {
  if (!raw) return [];
  try {
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    return data
      .flatMap((entry) => {
        const parsed = savedSchema.safeParse(entry);
        return parsed.success ? [parsed.data] : [];
      })
      .slice(0, MAX_SAVED);
  } catch {
    return [];
  }
}

const CHANGED = "wiki:sim-saved";

export function readSaved(key: string): string | null {
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

/** Guarda la lista; false si el navegador no lo permite (bloqueado o lleno). */
export function writeSaved(key: string, list: SavedFight[]): boolean {
  try {
    globalThis.localStorage.setItem(key, JSON.stringify(list));
  } catch {
    return false;
  }
  globalThis.dispatchEvent?.(new Event(CHANGED));
  return true;
}

/** Avisa cuando cambia lo guardado, en esta pestaña o en otra. */
export function subscribeSaved(onChange: () => void): () => void {
  window.addEventListener(CHANGED, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** Al cerrar sesión: ninguna pelea guardada queda para quien use después este dispositivo. */
export function clearSavedFights(): void {
  try {
    const storage = globalThis.localStorage;
    if (!storage) return;
    const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i));
    for (const key of keys) if (key?.startsWith(SAVED_PREFIX)) storage.removeItem(key);
  } catch {
    // almacenamiento bloqueado
  }
}
