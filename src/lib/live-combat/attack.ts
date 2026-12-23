import {
  blockDamageExact,
  counterGoesFirst,
  CRIT_BASE,
  deflectExact,
  dodge,
  exceedsReaction,
} from "@/engines/combat/rolleandou/defenses";
import { chance, roundHalfUp } from "@/engines/combat/rng";
import {
  ALL_DEFENSES,
  ATTACK_STATS,
  type BasicAttackKind,
  type Defense,
  type StatKey,
} from "@/engines/combat/types";
import { esLiveCombat } from "@/i18n/live-combat";
import {
  activeEffects,
  alreadyPaid,
  attacksOf,
  bestAttack,
  changeHp,
  get,
  isUp,
  lastSeen,
  maxOf,
  nameOf,
  notify,
  publicName,
  rollFor,
  roundOf,
  spend,
} from "./fight";
import type { Attack, Fight, Fighter, FollowUp, Proposal, TieChoice } from "./types";

// El ataque guiado: tiradas, defensa y cuenta. Las reglas son las del Simulador (engines/combat/rolleandou/defenses).
// Nada cambia la vida de nadie hasta `applyAttack`, que es el «Aplicar» del GM.

const t = esLiveCombat;
const n = (value: number) => String(Math.round(value * 100) / 100).replace(".", ",");

export const reactionOf = (c: Fighter) => 2 * maxOf(c, "v");
/** Con qué stat de daño se defiende: la del arma y, si no tiene, la fuerza. */
export const defenseStat = (c: Fighter): StatKey => (maxOf(c, "dmg") > 0 ? "dmg" : "f");
export const powerOf = (a: Attack) => a.damage * a.mult * (a.crit ? 2 : 1);

const CONCENTRATED = 1.2;
const isConcentrated = (f: Fight, c: Fighter) =>
  activeEffects(c, f.round).some((one) => one.name === t.states.concentrated);

export function newAttack(
  f: Fight,
  from: string,
  kind: BasicAttackKind,
  extra: Partial<Attack> = {},
): Attack {
  f.attack = {
    from,
    target: null,
    kind,
    abilityId: null,
    cost: 0,
    mult: 1,
    critBonus: 0,
    crit: false,
    speed: 0,
    damage: 0,
    allowed: ALL_DEFENSES,
    origin: "turn",
    defense: null,
    defSpeed: null,
    defDamage: null,
    tie: null,
    loop: null,
    cover: null,
    result: null,
    stack: [],
    proposal: null,
    ...extra,
  };
  return f.attack;
}

/** El GM ataca con una habilidad del que tiene el turno. */
export function abilityAttack(f: Fight, c: Fighter, abilityId: string) {
  const ability = c.abilities.find((one) => one.id === abilityId);
  if (!ability?.attack) return;
  newAttack(f, c.id, ability.attack.kind, {
    abilityId,
    cost: alreadyPaid(f, c, abilityId) ? 0 : ability.cost,
    mult: ability.attack.mult,
    critBonus: ability.attack.crit,
  });
}

export function rollAttack(f: Fight) {
  const a = f.attack;
  const from = get(f, a?.from);
  if (!a || !from) return;
  a.speed = rollFor(from, ATTACK_STATS[a.kind].speed);
  a.damage = rollFor(from, ATTACK_STATS[a.kind].damage);
  a.crit = chance(Math.min(1, CRIT_BASE + a.critBonus / 100), Math.random);
  a.defense = null;
  a.tie = null;
  evaluate(f);
}

export function aimAt(f: Fight, id: string) {
  const a = f.attack;
  if (!a) return;
  a.target = id;
  a.cover = null;
  // Lo que mandó un jugador ya viene tirado
  if (a.proposal) evaluate(f);
  else rollAttack(f);
}

// ── El jugador ataca desde su celular ────────────────────────────────────────────────────────────────────────────
// Lo que manda es una propuesta. El celular responde igual si es su turno de verdad o si está actuando un oculto.

export type AttackOption = Pick<Proposal, "label" | "kind" | "abilityId" | "cost" | "mult"> & {
  crit: number;
};
/** Con qué puede atacar un jugador: sin lo que el GM le oculta. */
export function attackOptions(c: Fighter): AttackOption[] {
  const known = (kind: BasicAttackKind) =>
    !c.secretStats.includes(ATTACK_STATS[kind].speed) &&
    !c.secretStats.includes(ATTACK_STATS[kind].damage);
  return [
    ...attacksOf(c).map((kind) => ({
      label: t.kinds[kind],
      kind,
      abilityId: null,
      cost: 0,
      mult: 1,
      crit: CRIT_BASE * 100,
    })),
    ...c.abilities.flatMap(({ id, name, cost, attack, secret }) =>
      attack && !secret
        ? [
            {
              label: name,
              kind: attack.kind,
              abilityId: id,
              cost,
              mult: attack.mult,
              crit: CRIT_BASE * 100 + attack.crit,
            },
          ]
        : [],
    ),
  ].filter((option) => known(option.kind));
}

/** ¿A quién puede apuntar un jugador? Los enemigos que ve en pie. */
export function targetsFor(f: Fight): Fighter[] {
  const round = lastSeen(f)?.round ?? f.round;
  return f.order.flatMap((id) => {
    const c = get(f, id);
    if (!c || c.hidden || c.side !== "enemy") return [];
    // el que cayó en un cierre de ronda que todavía no vieron, para ellos sigue en pie
    return c.status === "in" || c.charges.some((one) => one.round > round && one.fell) ? [c] : [];
  });
}

export type PlayerAttackInput = {
  kind: BasicAttackKind;
  abilityId: string | null;
  target: string | null;
  speed: number;
  damage: number;
  crit: boolean;
};
/** Llega el ataque de un jugador. El costo y el multiplicador salen de su ficha, nunca de lo que mandó. */
export function propose(f: Fight, pj: string, input: PlayerAttackInput) {
  const c = f.people.find((one) => one.pj === pj);
  if (!c || lastSeen(f)?.id !== c.id || f.proposal || f.attack?.proposal) return;
  const option = attackOptions(c).find(
    (one) => one.kind === input.kind && one.abilityId === input.abilityId,
  );
  if (!option || (option.cost > c.mana && !alreadyPaid(f, c, option.abilityId))) return;
  const target = targetsFor(f).find((one) => one.key === input.target);
  f.proposal = {
    pj,
    label: option.label,
    kind: option.kind,
    abilityId: option.abilityId,
    cost: option.cost,
    mult: option.mult,
    targetId: target?.id ?? null,
    speed: input.speed,
    damage: input.damage,
    crit: input.crit,
  };
  if (f.turn === c.id && !f.attack) takeProposal(f);
}

export function takeProposal(f: Fight) {
  const p = f.proposal;
  const c = f.people.find((one) => one.pj === p?.pj);
  if (!p || !c) return;
  f.proposal = null;
  newAttack(f, c.id, p.kind, {
    target: isUp(get(f, p.targetId)) ? p.targetId : null,
    abilityId: p.abilityId,
    cost: alreadyPaid(f, c, p.abilityId) ? 0 : p.cost,
    mult: p.mult,
    speed: p.speed,
    damage: p.damage,
    crit: p.crit,
    proposal: p,
  });
  evaluate(f);
}

/** El GM lo deja pasar (o cierra el ataque que estaba resolviendo). */
export function dropProposal(f: Fight) {
  const p = f.proposal ?? f.attack?.proposal;
  if (f.proposal) f.proposal = null;
  else f.attack = null;
  if (p) notify(f, t.notices.skipped, p.pj);
}

// ── La defensa ───────────────────────────────────────────────────────────────────────────────────────────────────

/** Las defensas que tiene ahora. Vacío: el golpe entra directo. */
export function defenseOptions(f: Fight): Defense[] {
  const a = f.attack;
  const target = get(f, a?.target);
  if (!a || !target || a.allowed.length === 0) return [];
  // El que se pone delante no esquiva
  if (a.cover?.arrives) return a.allowed.filter((one) => one !== "dodge");
  if (exceedsReaction(a.speed, maxOf(target, "v")))
    return target.far ? a.allowed.filter((one) => one === "block") : [];
  return a.allowed;
}

export function defend(f: Fight, defense: Defense) {
  const a = f.attack;
  const target = get(f, a?.target);
  if (!a || !target) return;
  const back = bestAttack(target);
  a.defense = defense;
  a.tie = null;
  a.loop = null;
  a.defSpeed =
    defense === "block"
      ? null
      : rollFor(target, defense === "counter" && back ? ATTACK_STATS[back].speed : "v");
  a.defDamage =
    defense === "block" || defense === "deflect" ? rollFor(target, defenseStat(target)) : null;
  evaluate(f);
}

export function breakTie(f: Fight, choice: TieChoice) {
  const a = f.attack;
  const target = get(f, a?.target);
  if (!a || !target) return;
  a.tie = choice;
  a.defDamage = choice === "weak" ? rollFor(target, defenseStat(target)) : null;
  evaluate(f);
}
export const isTied = (a: Attack) => a.defense === "dodge" && a.defSpeed === a.speed;

export function coverWith(f: Fight, id: string) {
  const a = f.attack;
  const c = get(f, id);
  if (!a?.target || !c) return;
  const speed = rollFor(c, "v");
  a.cover = { by: id, speed, arrives: speed > a.speed, for: a.target };
  if (a.cover.arrives) a.target = id;
  a.defense = null;
  evaluate(f);
}

/** Arma la cuenta con lo tirado hasta acá. No cambia la vida de nadie. */
export function evaluate(f: Fight) {
  const a = f.attack;
  if (!a || a.origin === "delayed") return;
  a.result = null;
  const from = get(f, a.from);
  const target = get(f, a.target);
  if (!from || !target) return;
  const power = powerOf(a);
  const options = defenseOptions(f);
  if (a.defense && a.defense !== "none" && !options.includes(a.defense)) a.defense = null;
  if (options.length === 0) a.defense = "none";
  else if (a.defense === "none") a.defense = null;
  if (!a.defense) return;

  const names = { from: nameOf(f, from), target: nameOf(f, target) };
  const blow = (c: Fighter, damage: number) => {
    const concentrated = isConcentrated(f, c);
    return {
      target: c.id,
      amount: Math.max(0, roundHalfUp(damage * (concentrated ? CONCENTRATED : 1) + 1e-9)),
      concentrated,
    };
  };
  const done = (
    reason: string,
    blows: ReturnType<typeof blow>[] = [],
    next: FollowUp | null = null,
    nextText = "",
  ) => {
    const extra = blows.some((one) => one.concentrated) ? ` ${t.reasons.concentrated}` : "";
    a.result = { reason: reason + extra, blows, next, nextText };
  };
  const back = bestAttack(target);
  const answer = (
    origin: "counter" | "free" | "quick",
    extra: { speed?: number; beats?: number } = {},
  ): FollowUp | null =>
    back && {
      type: "attack",
      from: target.id,
      target: from.id,
      kind: back,
      origin,
      allowed: ALL_DEFENSES,
      speed: extra.speed ?? null,
      beats: extra.beats ?? null,
      later: null,
    };
  const block = (own: number) => {
    const damage = blockDamageExact(own, power);
    const reason =
      own > power
        ? t.reasons.blockAll(n(own), n(power))
        : own === power
          ? t.reasons.blockTie(n(power))
          : t.reasons.blockPart(n(power), n(own), n(damage));
    return { reason, blows: damage > 0 ? [blow(target, damage)] : [] };
  };

  switch (a.defense) {
    case "none":
      return done(
        a.allowed.length > 0
          ? t.reasons.tooFast(n(a.speed), names.target, n(reactionOf(target)))
          : t.reasons.noTime(names.target),
        [blow(target, power)],
      );
    case "block": {
      const result = block(a.defDamage ?? 0);
      return done(result.reason, result.blows);
    }
    case "dodge": {
      const own = a.defSpeed ?? 0;
      const result = dodge(own, a.speed);
      if (result === "avoided") return done(t.reasons.dodged(n(own), n(a.speed)));
      if (result === "hit")
        return done(t.reasons.notDodged(n(own), n(a.speed)), [blow(target, power)]);
      if (!a.tie) return;
      if (a.tie === "weak") {
        const weak = block((a.defDamage ?? 0) / 2);
        return done(`${t.reasons.weakBlock(n(a.defDamage ?? 0))} ${weak.reason}`, weak.blows);
      }
      return done(
        t.reasons.quick(n(own)),
        [blow(target, power)],
        answer("quick", { beats: own }),
        t.next.quick(names.target),
      );
    }
    case "deflect": {
      const rolls = {
        vDef: a.defSpeed ?? 0,
        dDef: a.defDamage ?? 0,
        vAtk: a.speed,
        dAtk: power,
      };
      const detail = t.reasons.versus(n(rolls.vDef), n(rolls.vAtk), n(rolls.dDef), n(rolls.dAtk));
      const result = deflectExact(rolls);
      if (result.kind === "exposed") {
        return done(
          t.reasons.exposed(detail),
          [blow(target, power)],
          {
            type: "attack",
            from: from.id,
            target: target.id,
            kind: a.kind,
            origin: "extra",
            allowed: ["block", "counter"],
            speed: null,
            beats: null,
            later: null,
          },
          t.next.extra(names.from),
        );
      }
      if (result.kind === "avoided")
        return done(t.reasons.deflected(detail), [], answer("free"), t.next.free(names.target));
      if (result.kind === "partial") {
        const hurt = result.to === "defender" ? target : from;
        const base = result.to === "defender" ? power : rolls.dDef;
        const share = base > 0 ? Math.round((result.damage / base) * 100) : 0;
        return done(
          t.reasons.partly(detail, share, n(base)),
          result.damage > 0 ? [blow(hurt, result.damage)] : [],
        );
      }
      a.loop ??= {
        attacker: rollFor(from, ATTACK_STATS[a.kind].damage),
        defender: rollFor(target, defenseStat(target)),
      };
      return done(
        t.reasons.allTied(detail),
        [blow(target, a.loop.attacker), blow(from, a.loop.defender)],
        { type: "again" },
        t.next.again,
      );
    }
    case "counter": {
      const speed = a.defSpeed ?? 0;
      const counter = answer("counter", { speed });
      if (counter?.type !== "attack")
        return done(t.reasons.noWeapon(names.target), [blow(target, power)]);
      if (counterGoesFirst(speed, a.speed)) {
        const later = {
          from: from.id,
          target: target.id,
          damage: power,
          reason: t.reasons.later(names.from),
        };
        return done(
          t.reasons.counterFirst(names.target, n(speed), n(a.speed)),
          [],
          { ...counter, later },
          t.next.counter(names.target),
        );
      }
      return done(
        t.reasons.counter(names.target),
        [blow(target, power)],
        counter,
        t.next.counter(names.target),
      );
    }
  }
}

/** El GM aceptó: recién acá cambia la vida. `follow` false: termina acá, sin contraataque. */
export function applyAttack(f: Fight, follow = true) {
  const a = f.attack;
  const from = get(f, a?.from);
  if (!a?.result || !from) return;
  const { next, blows } = a.result;
  const stack = [...a.stack];
  spend(f, from, a.abilityId, a.cost);
  if (from.pj && (a.proposal || a.origin === "turn")) from.attackedRound = roundOf(f, from);

  // Al que ataca se le dice si el golpe entró; ni cuánto, ni qué defensa hubo, ni si se cruzó alguien que no ve
  const aimed = get(f, a.cover?.arrives ? a.cover.for : a.target);
  const later = next?.type === "attack" ? next.later : null;
  if (from.pj && aimed && !aimed.hidden && !later) {
    const landed = blows.some((one) => one.target === aimed.id && one.amount > 0);
    const name = publicName(f, aimed);
    notify(f, landed ? t.notices.landed(name) : t.notices.missed(name), from.pj, {
      about: aimed.id,
    });
  }
  for (const blow of blows) if (blow.amount > 0) changeHp(f, [blow.target], -blow.amount);
  f.attack = null;

  if (next?.type === "again") {
    if (follow && isUp(from) && isUp(get(f, a.target))) {
      f.attack = { ...a, cost: 0, proposal: null, stack, loop: null, result: null };
      evaluate(f);
      const again = f.attack.result as Attack["result"];
      if (again) again.reason = t.reasons.again;
      return;
    }
  } else if (next && follow && isUp(get(f, next.from)) && isUp(get(f, next.target))) {
    if (next.later) stack.push(next.later);
    const b = newAttack(f, next.from, next.kind, {
      target: next.target,
      origin: next.origin,
      allowed: next.allowed,
      stack,
    });
    rollAttack(f);
    if (next.speed !== null) b.speed = next.speed;
    if (next.beats !== null && b.speed <= next.beats) b.allowed = [];
    b.defense = null;
    evaluate(f);
    return;
  } else if (later) {
    stack.push(later);
  }

  for (let hit = stack.pop(); hit; hit = stack.pop()) {
    const target = get(f, hit.target);
    if (!isUp(get(f, hit.from)) || !isUp(target)) continue;
    const concentrated = isConcentrated(f, target);
    newAttack(f, hit.from, a.kind, {
      target: hit.target,
      origin: "delayed",
      defense: "none",
      stack,
      result: {
        reason: hit.reason,
        blows: [
          {
            target: hit.target,
            amount: Math.max(0, roundHalfUp(hit.damage * (concentrated ? CONCENTRATED : 1))),
            concentrated,
          },
        ],
        next: null,
        nextText: "",
      },
    });
    return;
  }
}
