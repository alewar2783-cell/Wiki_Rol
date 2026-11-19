import type { Rng } from "../../dice/roll-die";
import { diceMax, rollStat, type StatRoll } from "../dice";
import type { CombatantStatus, CombatEvent, AttackSource, DamageCause, Thought } from "../events";
import { distributionOf, expected } from "../odds";
import { chance, createRng } from "../rng";
import {
  ALL_DEFENSES,
  ATTACK_STATS,
  type BasicAttackKind,
  type Combatant,
  type Defense,
  defenseDamageStat,
} from "../types";
import {
  availableAttacks,
  chooseDefense,
  chooseInterposer,
  chooseTieResponse,
  wantsToContinueLoop,
} from "./ai";
import {
  blockDamage,
  CRIT_BASE,
  counterGoesFirst,
  deflect,
  dodge,
  exceedsReaction,
} from "./defenses";

// Un ataque completo y todas sus reacciones: tiradas, crítico, Reacción, interponerse, defensa elegida,
// su resolución (empate, desprotegido, contraataques, loop) y los daños. Los combatientes viven en el
// contexto y se modifican acá; cada paso deja un evento.

/** Cuántas reacciones encadenadas se permiten; al llegar, el ataque entra sin defensa. */
export const MAX_REACTION_DEPTH = 3;
/** Tope de vueltas del loop de Desviar. */
export const MAX_LOOP_ROUNDS = 20;

/** El estado vivo de la pelea: lo único que se modifica. */
export type AttackContext = {
  rng: Rng;
  round: number;
  combatants: Combatant[];
  status: Record<string, CombatantStatus>;
  events: CombatEvent[];
};

/** Copia a los combatientes (nunca se modifican los de afuera) y marca fuera de combate a los de 0 HP. */
export function createContext(combatants: Combatant[], rng: Rng): AttackContext {
  const copies = combatants.map((c) => structuredClone(c));
  return {
    rng,
    round: 0,
    combatants: copies,
    status: Object.fromEntries(copies.map((c) => [c.id, c.hp > 0 ? "active" : "down"])),
    events: [],
  };
}

export function isActive(ctx: AttackContext, c: Combatant): boolean {
  return ctx.status[c.id] === "active";
}

export function activeCombatants(ctx: AttackContext): Combatant[] {
  return ctx.combatants.filter((c) => isActive(ctx, c));
}

export function getCombatant(ctx: AttackContext, id: string): Combatant {
  return ctx.combatants.find((c) => c.id === id) as Combatant;
}

export function emit(ctx: AttackContext, event: CombatEvent): void {
  ctx.events.push(event);
}

export function think(ctx: AttackContext, who: string, thought: Thought): void {
  emit(ctx, { type: "think", round: ctx.round, who, ...thought });
}

type Rolled = {
  kind: BasicAttackKind;
  speed: StatRoll;
  damage: StatRoll;
  crit: boolean;
  power: number;
};

/** Tira velocidad, daño y crítico (en ese orden); el crítico duplica el daño antes de la defensa. */
function rollAttack(
  ctx: AttackContext,
  who: Combatant,
  kind: BasicAttackKind,
  /** Si la velocidad ya se tiró (contraataque), se usa esa. */
  rolledSpeed?: StatRoll,
): Rolled {
  const stats = ATTACK_STATS[kind];
  const speed = rolledSpeed ?? rollStat(who.stats[stats.speed], who.vars, ctx.rng);
  const damage = rollStat(who.stats[stats.damage], who.vars, ctx.rng);
  const crit = chance(CRIT_BASE, ctx.rng);
  return { kind, speed, damage, crit, power: crit ? damage.total * 2 : damage.total };
}

/** El ataque básico de mayor daño esperado (para contraataques e improvisados); null si no tiene ninguno. */
function bestAttack(c: Combatant): BasicAttackKind | null {
  const rng = createRng(0);
  let best: BasicAttackKind | null = null;
  let bestMean = -1;
  for (const kind of availableAttacks(c)) {
    const mean = expected(
      distributionOf(c.stats[ATTACK_STATS[kind].damage], c.vars, rng),
      (v) => v,
    );
    if (mean > bestMean) {
      best = kind;
      bestMean = mean;
    }
  }
  return best;
}

/** Baja el HP (nunca de 0), deja el evento y, si llega a 0, saca al combatiente de la pelea. */
function applyDamage(
  ctx: AttackContext,
  target: Combatant,
  amount: number,
  from: string,
  cause: DamageCause,
): void {
  if (!isActive(ctx, target) || amount <= 0) return;
  const hpBefore = target.hp;
  target.hp = Math.max(0, hpBefore - amount);
  emit(ctx, {
    type: "damage",
    round: ctx.round,
    target: target.id,
    from,
    amount,
    cause,
    hpBefore,
    hpAfter: target.hp,
  });
  if (target.hp <= 0) {
    ctx.status[target.id] = "down";
    emit(ctx, { type: "down", round: ctx.round, combatant: target.id });
  }
}

export type AttackOptions = {
  depth?: number;
  source?: AttackSource;
  /** Las defensas que se pueden elegir (por defecto las cuatro). */
  allowed?: Defense[];
};

/** Un ataque básico completo, con todas sus reacciones. */
export function performAttack(
  ctx: AttackContext,
  attackerId: string,
  targetId: string,
  kind: BasicAttackKind,
  options: AttackOptions = {},
): void {
  const attacker = getCombatant(ctx, attackerId);
  const rolled = rollAttack(ctx, attacker, kind);
  resolve(ctx, {
    attacker,
    target: getCombatant(ctx, targetId),
    rolled,
    depth: options.depth ?? 0,
    source: options.source ?? "turn",
    allowed: options.allowed ?? ALL_DEFENSES,
  });
}

type Step = {
  attacker: Combatant;
  target: Combatant;
  rolled: Rolled;
  depth: number;
  source: AttackSource;
  allowed: Defense[];
};

function resolve(ctx: AttackContext, step: Step): void {
  const { attacker, rolled: r, depth } = step;
  emit(ctx, {
    type: "attack",
    round: ctx.round,
    attacker: attacker.id,
    target: step.target.id,
    kind: r.kind,
    source: step.source,
    depth,
    speed: r.speed,
    damage: r.damage,
    crit: r.crit,
    power: r.power,
  });
  if (step.allowed.length === 0) {
    applyDamage(ctx, step.target, r.power, attacker.id, "unguarded");
    return;
  }

  let defender = step.target;
  let allowed = step.allowed;
  let interposed = false;
  if (depth === 0) {
    const interposer = tryInterpose(ctx, step);
    if (interposer) {
      defender = interposer;
      interposed = true;
      allowed = allowed.filter((d) => d !== "dodge");
    }
  }

  if (!interposed) {
    const vMax = diceMax(defender.stats.v, defender.vars);
    if (exceedsReaction(r.speed.total, vMax)) {
      emit(ctx, {
        type: "reaction-exceeded",
        round: ctx.round,
        attacker: attacker.id,
        target: defender.id,
        attackSpeed: r.speed.total,
        reaction: 2 * vMax,
        farOrReady: defender.farOrReady,
      });
      allowed = defender.farOrReady ? allowed.filter((d) => d === "block") : [];
    }
  }

  if (depth >= MAX_REACTION_DEPTH || allowed.length === 0) {
    applyDamage(ctx, defender, r.power, attacker.id, "unguarded");
    return;
  }
  defend(ctx, { ...step, target: defender, allowed });
}

/** Alguien del bando del objetivo intenta ponerse delante; devuelve quién llegó, o null. */
function tryInterpose(ctx: AttackContext, step: Step): Combatant | null {
  const { attacker, target, rolled: r } = step;
  const hasAllies = activeCombatants(ctx).some((c) => c.side === target.side && c.id !== target.id);
  if (!hasAllies) return null;
  const scored = chooseInterposer(
    target,
    attacker,
    r.kind,
    { combatants: activeCombatants(ctx), round: ctx.round },
    ctx.rng,
  );
  think(ctx, target.id, { topic: "interpose", scored });
  if (scored.choice === null) return null;
  const interposer = getCombatant(ctx, scored.choice);
  const roll = rollStat(interposer.stats.v, interposer.vars, ctx.rng);
  const reached = roll.total > r.speed.total;
  emit(ctx, {
    type: "interpose",
    round: ctx.round,
    interposer: interposer.id,
    target: target.id,
    roll,
    attackSpeed: r.speed.total,
    reached,
  });
  return reached ? interposer : null;
}

/** El defensor (ya definido en `target`) elige una de las defensas permitidas y se resuelve. */
function defend(ctx: AttackContext, step: Step): void {
  const { attacker, target: defender, rolled: r } = step;
  const scored = chooseDefense(defender, attacker, r.kind, step.allowed, ctx.rng);
  think(ctx, defender.id, { topic: "defense", scored });
  const rollV = () => rollStat(defender.stats.v, defender.vars, ctx.rng);
  const rollD = () => rollStat(defender.stats[defenseDamageStat(defender)], defender.vars, ctx.rng);
  const report = (
    defense: Defense,
    result: Extract<CombatEvent, { type: "defense" }>["result"],
    vDef: StatRoll | null,
    dDef: StatRoll | null,
    partial?: { to: "defender" | "attacker"; stat: "v" | "d" },
  ) =>
    emit(ctx, {
      type: "defense",
      round: ctx.round,
      defender: defender.id,
      attacker: attacker.id,
      defense,
      vDef,
      dDef,
      attackSpeed: r.speed.total,
      attackPower: r.power,
      result,
      partialTo: partial?.to ?? null,
      partialStat: partial?.stat ?? null,
    });
  const hit = (amount: number, cause: DamageCause) =>
    applyDamage(ctx, defender, amount, attacker.id, cause);

  switch (scored.choice) {
    case "dodge": {
      const vDef = rollV();
      const result = dodge(vDef.total, r.speed.total);
      report("dodge", result, vDef, null);
      if (result === "hit") hit(r.power, "hit");
      if (result === "tie") answerTie(ctx, step, vDef);
      return;
    }
    case "block": {
      const dDef = rollD();
      const result = dDef.total > r.power ? "blocked" : dDef.total === r.power ? "tie" : "reduced";
      report("block", result, null, dDef);
      hit(blockDamage(dDef.total, r.power), "block");
      return;
    }
    case "deflect":
      deflectDefense(ctx, step, rollV(), rollD(), report, hit);
      return;
    case "counter":
      counterDefense(ctx, step, report, hit);
      return;
  }
}

type Report = (
  defense: Defense,
  result: Extract<CombatEvent, { type: "defense" }>["result"],
  vDef: StatRoll | null,
  dDef: StatRoll | null,
  partial?: { to: "defender" | "attacker"; stat: "v" | "d" },
) => void;

/** Empate al Esquivar: ataque rápido improvisado o bloqueo débil. */
function answerTie(ctx: AttackContext, step: Step, vDef: StatRoll): void {
  const { attacker, target: defender, rolled: r, depth } = step;
  const scored = chooseTieResponse(defender, attacker, ctx.rng);
  think(ctx, defender.id, { topic: "tie-response", scored });
  const base = {
    type: "tie-response" as const,
    round: ctx.round,
    defender: defender.id,
    attacker: attacker.id,
    tieV: vDef.total,
  };
  if (scored.choice === "weakBlock") {
    const dDef = rollStat(defender.stats[defenseDamageStat(defender)], defender.vars, ctx.rng);
    const damage = blockDamage(dDef.total / 2, r.power);
    emit(ctx, { ...base, response: "weakBlock", dDef, damage });
    applyDamage(ctx, defender, damage, attacker.id, "weak-block");
    return;
  }
  emit(ctx, { ...base, response: "improvised", dDef: null, damage: null });
  applyDamage(ctx, defender, r.power, attacker.id, "tie");
  const kind = bestAttack(defender);
  if (kind === null || !isActive(ctx, defender)) return;
  const improvised = rollAttack(ctx, defender, kind);
  resolve(ctx, {
    attacker: defender,
    target: attacker,
    rolled: improvised,
    depth: depth + 1,
    source: "improvised",
    allowed: improvised.speed.total > vDef.total ? ALL_DEFENSES : [],
  });
}

function deflectDefense(
  ctx: AttackContext,
  step: Step,
  vDef: StatRoll,
  dDef: StatRoll,
  report: Report,
  hit: (amount: number, cause: DamageCause) => void,
): void {
  const { attacker, target: defender, rolled: r, depth } = step;
  const result = deflect({
    vDef: vDef.total,
    dDef: dDef.total,
    vAtk: r.speed.total,
    dAtk: r.power,
  });
  report(
    "deflect",
    result.kind,
    vDef,
    dDef,
    result.kind === "partial" ? { to: result.to, stat: result.stat } : undefined,
  );

  if (result.kind === "exposed") {
    hit(r.power, "deflect");
    emit(ctx, { type: "exposed", round: ctx.round, defender: defender.id, attacker: attacker.id });
    if (!isActive(ctx, defender)) return;
    resolve(ctx, {
      attacker,
      target: defender,
      rolled: rollAttack(ctx, attacker, r.kind),
      depth: depth + 1,
      source: "extra",
      allowed: ["block", "counter"],
    });
  } else if (result.kind === "avoided") {
    const kind = bestAttack(defender);
    if (kind === null) return;
    const counter = rollAttack(ctx, defender, kind);
    emit(ctx, {
      type: "counter",
      round: ctx.round,
      who: defender.id,
      target: attacker.id,
      kind,
      free: true,
      first: false,
      vCounter: counter.speed.total,
      vAttack: r.speed.total,
    });
    resolve(ctx, {
      attacker: defender,
      target: attacker,
      rolled: counter,
      depth: depth + 1,
      source: "free-counter",
      allowed: ALL_DEFENSES,
    });
  } else if (result.kind === "partial") {
    const receiver = result.to === "defender" ? defender : attacker;
    const giver = result.to === "defender" ? attacker : defender;
    if (result.stat === "v") {
      emit(ctx, { type: "pushed", round: ctx.round, target: receiver.id, by: giver.id });
    }
    applyDamage(ctx, receiver, result.damage, giver.id, "deflect");
  } else {
    loopRounds(ctx, step);
  }
}

/** Loop de golpes mutuos: tiradas nuevas, daño completo para los dos, hasta 20 vueltas. */
function loopRounds(ctx: AttackContext, step: Step): void {
  const { attacker, target: defender, rolled: r } = step;
  const attackDamage = ATTACK_STATS[r.kind].damage;
  for (let n = 1; n <= MAX_LOOP_ROUNDS; n++) {
    if (!wantsToContinueLoop(attacker, defender) || !wantsToContinueLoop(defender, attacker))
      return;
    const a = rollStat(attacker.stats[attackDamage], attacker.vars, ctx.rng);
    const aCrit = chance(CRIT_BASE, ctx.rng);
    const d = rollStat(defender.stats[defenseDamageStat(defender)], defender.vars, ctx.rng);
    const dCrit = chance(CRIT_BASE, ctx.rng);
    const aPower = aCrit ? a.total * 2 : a.total;
    const dPower = dCrit ? d.total * 2 : d.total;
    emit(ctx, {
      type: "loop-round",
      round: ctx.round,
      n,
      attacker: attacker.id,
      defender: defender.id,
      attackerDamage: a,
      attackerCrit: aCrit,
      attackerPower: aPower,
      defenderDamage: d,
      defenderCrit: dCrit,
      defenderPower: dPower,
    });
    applyDamage(ctx, defender, aPower, attacker.id, "loop");
    applyDamage(ctx, attacker, dPower, defender.id, "loop");
    if (!isActive(ctx, attacker) || !isActive(ctx, defender)) return;
  }
}

/** Contraatacar: el ataque entra y después va el contraataque, salvo que el defensor sea 1,7 veces más rápido. */
function counterDefense(
  ctx: AttackContext,
  step: Step,
  report: Report,
  hit: (amount: number, cause: DamageCause) => void,
): void {
  const { attacker, target: defender, rolled: r, depth } = step;
  report("counter", "counter", null, null);
  const kind = bestAttack(defender);
  if (kind === null) {
    hit(r.power, "hit");
    return;
  }
  // La V del contraataque se tira ya (decide si va primero); su daño y crítico, solo si de verdad ataca
  const speed = rollStat(defender.stats[ATTACK_STATS[kind].speed], defender.vars, ctx.rng);
  const first = counterGoesFirst(speed.total, r.speed.total);
  const strike = () => {
    const counter = rollAttack(ctx, defender, kind, speed);
    emit(ctx, {
      type: "counter",
      round: ctx.round,
      who: defender.id,
      target: attacker.id,
      kind,
      free: false,
      first,
      vCounter: speed.total,
      vAttack: r.speed.total,
    });
    resolve(ctx, {
      attacker: defender,
      target: attacker,
      rolled: counter,
      depth: depth + 1,
      source: "counter",
      allowed: ALL_DEFENSES,
    });
  };
  if (first) {
    strike();
    // Si el contraataque lo dejó fuera, el ataque original no llega
    if (isActive(ctx, attacker)) hit(r.power, "hit");
    return;
  }
  hit(r.power, "hit");
  if (isActive(ctx, defender)) strike();
}
