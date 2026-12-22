import { z } from "zod";
import { breakTie, defend, defenseOptions, isTied, propose } from "./attack";
import { changeHp, get, isUp, lastSeen, spend } from "./fight";
import type { Fight } from "./types";

// Lo que manda un jugador desde su celular. Llega al buzón y lo aplica la pantalla del GM: acá se comprueba de nuevo
// todo, porque lo escribió otra persona. Lo que ya no corresponde se descarta sin avisar.

const number = z.number().int().min(0).max(9999);

export const playerInputSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("defend"),
    defense: z.enum(["dodge", "block", "deflect", "counter"]),
  }),
  z.object({ kind: z.literal("tie"), choice: z.enum(["quick", "weak"]) }),
  z.object({
    kind: z.literal("attack"),
    attack: z.enum(["melee", "unarmed", "ranged", "magic"]),
    abilityId: z.string().max(60).nullable(),
    target: z.string().max(60).nullable(),
    speed: number,
    damage: number,
    crit: z.boolean(),
  }),
  z.object({ kind: z.literal("again") }),
  z.object({ kind: z.literal("hp"), delta: z.number().int().min(-9999).max(9999) }),
  z.object({ kind: z.literal("mana"), abilityId: z.string().max(60) }),
]);
export type PlayerInput = z.infer<typeof playerInputSchema>;

/** Una fila del buzón. */
export type InboxRow = { id: string; participationId: string; kind: string; payload: unknown };

/**
 * Aplica lo que mandó un jugador. Devuelve cómo se llama en «Deshacer»: `undo` null, no se deshace (elegir una defensa
 * no cambia nada todavía).
 */
export function applyInput(
  f: Fight,
  row: InboxRow,
  label: {
    hp: (name: string, delta: number) => string;
    used: (name: string, what: string) => string;
  },
): { undo: string | null } {
  const nothing = { undo: null };
  const c = f.people.find((one) => one.pj === row.participationId);
  const parsed = playerInputSchema.safeParse({
    ...(typeof row.payload === "object" ? row.payload : {}),
    kind: row.kind,
  });
  if (!c || !parsed.success) return nothing;
  const input = parsed.data;
  const attacked = f.attack?.target === c.id && !get(f, f.attack.from)?.hidden;

  switch (input.kind) {
    case "defend":
      if (attacked && !f.attack?.defense && defenseOptions(f).includes(input.defense))
        defend(f, input.defense);
      return nothing;
    case "tie":
      if (attacked && f.attack && isTied(f.attack) && !f.attack.tie) breakTie(f, input.choice);
      return nothing;
    case "attack":
      propose(f, row.participationId, { ...input, kind: input.attack });
      return nothing;
    case "again":
      if (lastSeen(f)?.id === c.id) c.attackedRound = null;
      return nothing;
    case "hp":
      if (input.delta === 0 || c.secretHp) return nothing;
      changeHp(f, [c.id], input.delta);
      if (c.hp > 0 && c.status === "out") c.status = "in";
      return { undo: label.hp(c.name, input.delta) };
    case "mana": {
      const ability = c.abilities.find((one) => one.id === input.abilityId && !one.secret);
      const round = lastSeen(f)?.round;
      if (!ability || !isUp(c) || ability.cost > c.mana) return nothing;
      if (c.used?.abilityId === ability.id && c.used.round === round) return nothing;
      spend(f, c, ability.id, ability.cost);
      return { undo: label.used(c.name, ability.name) };
    }
  }
}
