import { z } from "zod";
import { abilityCombatSchema } from "@/lib/combat/ability-schema";
import { MAX_NOTE, MAX_NOTES } from "./fight";
import type { Fight } from "./types";

// La forma de una pelea guardada. La escribe la pantalla del GM (y la lee solo él): se comprueba al guardar y al leer
// para que un dato roto dé un error claro y no una pantalla a medias.

const text = z.string().max(400);
const id = z.string().max(60);
const noteText = z.string().max(MAX_NOTE);
const int = z.number().int().min(-99999).max(99999);
const round = z.number().int().min(0).max(9999);
const kind = z.enum(["melee", "unarmed", "ranged", "magic"]);
const defense = z.enum(["dodge", "block", "deflect", "counter"]);
const stat = z.enum(["v", "precision", "f", "dmg", "dmgD", "dmgM"]);

const fighter = z.object({
  id,
  pin: z.uuid().nullish(),
  key: id,
  pj: z.uuid().nullable(),
  name: text,
  alias: text,
  num: z.number().int().nullable(),
  side: z.enum(["party", "enemy"]),
  icon: text.nullable(),
  tone: z.number().int().min(1).max(8),
  stats: z.record(stat, text),
  secretStats: z.array(stat).max(6),
  secretHp: z.boolean(),
  sheetHp: z.boolean(),
  secretMana: z.boolean(),
  hp: int,
  hpMax: int,
  mana: int,
  manaMax: int,
  abilities: z
    .array(
      z.object({
        id,
        name: text,
        text: z.string().max(2000),
        cost: int,
        attack: z.object({ kind, mult: z.number(), crit: z.number() }).nullable(),
        onHit: z.string().max(600),
        secret: z.boolean(),
        combat: abilityCombatSchema.nullish(),
        uses: int.nullish(),
      }),
    )
    .max(80),
  init: int,
  hidden: z.boolean(),
  far: z.boolean(),
  status: z.enum(["in", "out", "fled", "yielded"]),
  effects: z
    .array(
      z.object({
        name: text,
        damage: int,
        rounds: round.nullable(),
        until: round.nullable(),
        causes: z.record(z.string(), round.nullable()),
        mods: z
          .array(
            z.object({
              stat,
              op: z.enum(["flat", "percent"]),
              value: z.number().min(-1e6).max(1e6),
              appliesTo: z.enum(["roll", "max", "both"]),
            }),
          )
          .max(30)
          .optional(),
      }),
    )
    .max(60),
  charges: z.array(z.object({ round, amount: int, fell: z.boolean() })).max(400),
  show: z.object({ hp: z.enum(["", "words", "numbers"]), effects: z.boolean() }),
  used: z.object({ abilityId: id, round }).nullable(),
  attackedRound: round.nullable(),
});

const proposal = z.object({
  pj: id,
  label: text,
  kind,
  abilityId: id.nullable(),
  cost: int,
  mult: z.number(),
  targetId: id.nullable(),
  speed: int,
  damage: int,
  crit: z.boolean(),
});
const delayed = z.object({ from: id, target: id, damage: z.number(), reason: text });
const origin = z.enum(["turn", "counter", "free", "quick", "extra", "delayed"]);
const attack = z.object({
  from: id,
  target: id.nullable(),
  kind,
  abilityId: id.nullable(),
  cost: int,
  mult: z.number(),
  critBonus: z.number(),
  crit: z.boolean(),
  speed: int,
  damage: int,
  allowed: z.array(defense),
  origin,
  defense: z.union([defense, z.literal("none")]).nullable(),
  defSpeed: int.nullable(),
  defDamage: int.nullable(),
  tie: z.enum(["quick", "weak"]).nullable(),
  loop: z.object({ attacker: int, defender: int }).nullable(),
  cover: z.object({ by: id, speed: int, arrives: z.boolean(), for: id }).nullable(),
  result: z
    .object({
      reason: text,
      blows: z.array(z.object({ target: id, amount: int, concentrated: z.boolean() })),
      next: z
        .discriminatedUnion("type", [
          z.object({ type: z.literal("again") }),
          z.object({
            type: z.literal("attack"),
            from: id,
            target: id,
            kind,
            origin,
            allowed: z.array(defense),
            speed: int.nullable(),
            beats: int.nullable(),
            later: delayed.nullable(),
          }),
        ])
        .nullable(),
      nextText: text,
    })
    .nullable(),
  stack: z.array(delayed).max(100),
  proposal: proposal.nullable(),
});

const summaryRow = z.object({
  name: text,
  word: text,
  hp: int,
  max: int,
  hidden: z.boolean(),
  pj: id.nullable(),
});
const lasting = z
  .array(z.object({ pj: id, name: text, effects: z.array(z.object({ name: text, damage: int })) }))
  .max(40);
const summary = z.object({
  rounds: round,
  minutes: z.number().int().min(0),
  party: z.array(summaryRow),
  enemies: z.array(summaryRow),
  rested: z.boolean(),
  lasting,
  notes: z
    .array(z.object({ round, who: text, text: noteText, shown: z.boolean() }))
    .max(MAX_NOTES)
    .optional(),
  pub: z
    .object({
      rounds: round,
      enemies: z.array(z.object({ name: text, word: text.nullable() })),
      notes: z
        .array(z.object({ who: text.nullable(), text: noteText }))
        .max(MAX_NOTES)
        .optional(),
    })
    .nullable(),
});

export const MAX_FIGHTERS = 60;
export const fightSchema: z.ZodType<Fight> = z.object({
  people: z.array(fighter).max(MAX_FIGHTERS),
  order: z.array(id).max(MAX_FIGHTERS),
  turn: id.nullable(),
  round,
  acted: z.array(id).max(1000),
  seen: z.array(z.object({ id, round })).max(60),
  notices: z
    .array(
      z.object({
        text,
        to: id.nullable(),
        except: id.nullable().optional(),
        about: id.optional(),
        topic: z.enum(["hp", "numbers", "effects", "own"]).optional(),
        from: round.optional(),
      }),
    )
    .max(60),
  attack: attack.nullable(),
  closing: z
    .object({
      ended: z.array(z.object({ id, name: text })),
      damages: z.array(z.object({ id, amount: int, name: text, fell: z.boolean() })),
    })
    .nullable(),
  proposal: proposal.nullable(),
  startedAt: z.number(),
  notes: z
    .array(z.object({ id, round, who: id.nullable(), text: noteText, shown: z.boolean() }))
    .max(MAX_NOTES)
    .optional(),
  summary: summary.nullable(),
  origin: z
    .object({
      dungeonId: z.uuid(),
      floorId: z.uuid(),
      roomId: z.uuid(),
      room: text,
      pins: z.record(z.uuid(), z.number().int().min(1).max(20_000)),
    })
    .nullish(),
});

/** De una pelea archivada solo queda el resumen. */
export const closedSchema = z.object({ summary });
