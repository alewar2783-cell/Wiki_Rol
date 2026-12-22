import { ATTACK_STATS, type BasicAttackKind, type Defense } from "@/engines/combat/types";
import { type AttackOption, attackOptions, defenseOptions, isTied, targetsFor } from "./attack";
import { activeEffects, get, isUp, lastSeen, nextTurn, publicName, wordOf } from "./fight";
import type { Fight, Fighter, Notice } from "./types";

// Lo que ve un jugador. Sale armado de cero: nombres públicos, palabras en vez de números y nada de los ocultos. Es lo
// ÚNICO que se guarda en su fila de `live_combat_views`: lo que no sale de acá, el jugador no lo puede ver.
//
// Regla del dueño: el jugador no sabe cuánto sacó el enemigo, cuánta vida tiene ni nada de él, salvo que el GM lo
// muestre. Ve los estados que causó su propio personaje.

export type ViewRow = {
  key: string;
  name: string;
  icon: string | null;
  tone: number;
  turn: boolean;
  me: boolean;
  pj: boolean;
  word: string | null;
  hp: { now: number; max: number } | null;
  effects: string[];
  out: boolean;
};
export type ViewTarget = Pick<ViewRow, "key" | "name" | "icon" | "tone">;
export type ViewAttack = AttackOption & { speed: string; damage: string; affordable: boolean };
export type ViewMe = {
  name: string;
  /** null: el GM se la oculta también en su ficha. */
  hp: { now: number; max: number } | null;
  mana: { now: number; max: number } | null;
  effects: { name: string; left: number | null }[];
  abilities: {
    id: string;
    name: string;
    text: string;
    cost: number;
    isAttack: boolean;
    used: boolean;
  }[];
  up: boolean;
};
export type PlayerView =
  | { state: "none" }
  | {
      state: "end";
      rounds: number;
      enemies: { name: string; word: string | null }[];
    }
  | {
      state: "fight";
      round: number;
      turn: ViewRow;
      next: { name: string; me: boolean } | null;
      me: ViewMe;
      /** Lo atacan: tiene que elegir cómo se defiende. */
      request: { from: string; options: Defense[]; chosen: Defense | null; tied: boolean } | null;
      attack:
        | { sent: false; again: boolean; targets: ViewTarget[] }
        | {
            sent: true;
            label: string;
            target: string | null;
            speed: number;
            damage: number;
            mult: number;
            crit: boolean;
          }
        | null;
      attacks: ViewAttack[];
      list: ViewRow[];
      notices: string[];
    };

const SHOWN_NOTICES = 3;

/** Un aviso sobre un enemigo se calla si el GM volvió a taparlo. */
function stillValid(f: Fight, notice: Notice): boolean {
  if (!notice.about) return true;
  const c = get(f, notice.about);
  if (!c || c.hidden) return false;
  switch (notice.topic) {
    case "hp":
      return c.show.hp !== "";
    case "numbers":
      return c.show.hp === "numbers";
    case "effects":
      return c.show.effects;
    default:
      return true;
  }
}

/**
 * La vista de un jugador. null: para él no cambió nada (la pelea empezó con el turno de alguien oculto, así que todavía
 * no se enteró): se deja la fila que tenía.
 */
export function playerView(f: Fight, pj: string): PlayerView | null {
  if (f.summary) {
    const pub = f.summary.pub;
    return pub && { state: "end", rounds: pub.rounds, enemies: pub.enemies };
  }
  const last = lastSeen(f);
  const current = get(f, last?.id);
  const mine = f.people.find((c) => c.pj === pj);
  if (!last || !current || !mine) return null;
  const { round } = last;
  const visible = (c: Fighter | null): c is Fighter => c !== null && !c.hidden;

  // Lo que sacó un cierre de ronda que ellos todavía no vieron se muestra recién con el próximo turno visible
  const face = (c: Fighter): Fighter => {
    const later = c.charges.filter((one) => one.round > round);
    if (later.length === 0) return c;
    return {
      ...c,
      hp: Math.min(c.hpMax, c.hp + later.reduce((sum, one) => sum + one.amount, 0)),
      status: c.status === "out" && later.some((one) => one.fell) ? "in" : c.status,
    };
  };
  const standing = (c: Fighter | null) => c !== null && isUp(face(c));
  const base = (c: Fighter): ViewTarget => ({
    key: c.key,
    name: publicName(f, c),
    // con otro nombre, el dibujo de verdad lo delataría
    icon: c.alias ? null : c.icon,
    tone: c.alias ? 8 : c.tone,
  });
  const effectsOf = (c: Fighter) =>
    activeEffects(c, round).map((one) => ({
      name: one.name,
      left: one.until === null ? null : Math.min(one.rounds ?? one.until, one.until - round),
    }));

  const row = (real: Fighter): ViewRow => {
    const c = face(real);
    const common = { ...base(c), turn: c.id === current.id, me: c.id === mine.id, pj: !!c.pj };
    if (c.pj) {
      return {
        ...common,
        word: c.secretHp ? null : wordOf(c),
        hp: null,
        effects: effectsOf(c).map((one) => one.name),
        out: !isUp(c),
      };
    }
    const caused = c.effects.filter((one) => {
      const until = one.causes[pj];
      return until !== undefined && (until === null || until > round);
    });
    return {
      ...common,
      word: c.show.hp ? wordOf(c) : null,
      hp: c.show.hp === "numbers" ? { now: c.hp, max: c.hpMax } : null,
      effects: (c.show.effects ? effectsOf(c) : caused).map((one) => one.name),
      out: c.show.hp !== "" && !isUp(c),
    };
  };

  const me = face(mine);
  const paid = (abilityId: string | null) =>
    abilityId !== null && mine.used?.abilityId === abilityId && mine.used.round === round;
  const formula = (kind: BasicAttackKind, part: "speed" | "damage") =>
    mine.stats[ATTACK_STATS[kind][part]];

  return {
    state: "fight",
    round,
    turn: row(current),
    next: nextFor(),
    me: {
      name: mine.name,
      hp: mine.secretHp ? null : { now: me.hp, max: me.hpMax },
      mana: mine.secretMana || mine.manaMax <= 0 ? null : { now: mine.mana, max: mine.manaMax },
      effects: effectsOf(mine),
      abilities: mine.abilities
        .filter((one) => !one.secret)
        .map(({ id, name, text, cost, attack }) => ({
          id,
          name,
          text,
          cost,
          isAttack: attack !== null,
          used: paid(id),
        })),
      up: standing(mine),
    },
    request: requestFor(),
    attack: attackFor(),
    attacks: attackOptions(mine).map((option) => ({
      ...option,
      speed: formula(option.kind, "speed"),
      damage: formula(option.kind, "damage"),
      affordable: option.cost <= mine.mana || paid(option.abilityId),
    })),
    list: f.order.flatMap((id) => {
      const c = get(f, id);
      // El enemigo que ya no pelea sale de la lista sin decir por qué, salvo que el GM muestre su vida
      return visible(c) && (c.pj || standing(c) || c.id === current.id || c.show.hp)
        ? [row(c)]
        : [];
    }),
    notices: f.notices
      .filter(
        (one) =>
          (one.to === null ? one.except !== pj : one.to === pj) &&
          (one.from ?? 0) <= round &&
          stillValid(f, one),
      )
      .slice(-SHOWN_NOTICES)
      .map((one) => one.text)
      .reverse(),
  };

  function nextFor() {
    const ok = (c: Fighter | null) => visible(c) && standing(c);
    const seenNow = f.seen.filter((one) => one.round === round).map((one) => one.id);
    const acted = f.round === round ? f.acted.filter((id) => visible(get(f, id))) : [];
    const { id } =
      f.round > round
        ? { id: f.order.find((one) => ok(get(f, one))) ?? null }
        : nextTurn(f, current!.id, [...seenNow, ...acted], ok);
    const c = id === current!.id ? null : get(f, id);
    return c && { name: publicName(f, c), me: c.id === mine!.id };
  }

  function requestFor() {
    const a = f.attack;
    const from = get(f, a?.from);
    // Un oculto que ataca no manda el pedido: el GM le pregunta en la mesa
    if (!a || a.target !== mine!.id || a.origin === "delayed" || !visible(from)) return null;
    const options = defenseOptions(f);
    if (options.length === 0) return null;
    return {
      from: publicName(f, from),
      options,
      chosen: a.defense === "none" ? null : a.defense,
      tied: isTied(a) && a.tie === null,
    };
  }

  function attackFor() {
    const sent = [f.proposal, f.attack?.proposal].find((one) => one?.pj === pj);
    if (sent) {
      const target = get(f, sent.targetId);
      return {
        sent: true as const,
        label: sent.label,
        target: visible(target) ? publicName(f, target) : null,
        speed: sent.speed,
        damage: sent.damage,
        mult: sent.mult,
        crit: sent.crit,
      };
    }
    if (current!.id !== mine!.id || !standing(mine!)) return null;
    return {
      sent: false as const,
      again: mine!.attackedRound === round,
      targets: targetsFor(f).map(base),
    };
  }
}

/** Lo que se guarda en la ficha de cada personaje: los números que su jugador ya puede ver. */
export function sheetNumbers(f: Fight, c: Fighter): { hp: number; mana: number } {
  const round = f.summary ? Infinity : (lastSeen(f)?.round ?? 0);
  const later = c.charges.filter((one) => one.round > round);
  return {
    hp: Math.min(c.hpMax, c.hp + later.reduce((sum, one) => sum + one.amount, 0)),
    mana: c.mana,
  };
}
