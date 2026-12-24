import type { StatRoll } from "../dice";
import type { CombatEvent } from "../events";
import { createRng } from "../rng";
import { maxOf, rollOf } from "../stats";
import type { CombatSystem, Fight, FightConfig, FightResult, FightState } from "../system";
import type { Combatant } from "../types";
import { castAbility, readyNow, targetsOf, usableAbilities } from "./abilities";
import { type TurnAction, wantsToPursue } from "./ai";
import { chooseAction, chooseConcentration, chooseInterrupter, scoreParts } from "./ai-abilities";
import {
  activeCombatants,
  type AttackContext,
  createContext,
  emit,
  getCombatant,
  isActive,
  performAttack,
  think,
} from "./attack";
import { concentrate } from "./concentration";
import { type ChoosePart, recomputeMods, startTurnEffects } from "./effects";

// La pelea: iniciativa, rondas, turnos (atacar, huir, rendirse) y el final.

export const DEFAULT_MAX_ROUNDS = 200;
export const MAX_SIDES = 6;
export const MAX_COMBATANTS = 24;
/** Cuántas veces se vuelve a tirar un empate de iniciativa antes de dejarlo en el orden de entrada. */
const MAX_INITIATIVE_REROLLS = 20;

/** Un error en español si la pelea no se puede armar; null si está bien. */
export function validateFight(combatants: Combatant[]): string | null {
  const sides = new Set(combatants.map((c) => c.side)).size;
  if (sides < 2) return "Hacen falta al menos dos bandos.";
  if (sides > MAX_SIDES) return `Puede haber hasta ${MAX_SIDES} bandos.`;
  if (combatants.length > MAX_COMBATANTS)
    return `Puede haber hasta ${MAX_COMBATANTS} combatientes.`;
  return null;
}

/** Todos tiran V; los empatados vuelven a tirar entre ellos. Deja el orden y los eventos de desempate. */
function rollInitiative(ctx: AttackContext, ids: string[]): { id: string; roll: StatRoll }[] {
  const rollV = (id: string) => rollOf(getCombatant(ctx, id), "v", ctx.rng);
  const first = ids.map((id) => ({ id, roll: rollV(id) }));
  const rank = (entries: { id: string; roll: StatRoll }[], rerolls: number): string[] => {
    const groups = new Map<number, string[]>();
    for (const e of entries) groups.set(e.roll.total, [...(groups.get(e.roll.total) ?? []), e.id]);
    const order: string[] = [];
    for (const total of [...groups.keys()].sort((a, b) => b - a)) {
      const tied = groups.get(total) as string[];
      if (tied.length === 1 || rerolls >= MAX_INITIATIVE_REROLLS) {
        order.push(...tied);
        continue;
      }
      const again = tied.map((id) => ({ id, roll: rollV(id) }));
      emit(ctx, { type: "initiative-reroll", round: 0, rolls: again });
      order.push(...rank(again, rerolls + 1));
    }
    return order;
  };
  const order = rank(first, 0);
  return order.map((id) => ({
    id,
    roll: (first.find((e) => e.id === id) as { roll: StatRoll }).roll,
  }));
}

/** Los bandos con alguien en pie; 1 → victoria, 0 → todos fuera. */
function endEvent(ctx: AttackContext): Extract<CombatEvent, { type: "end" }> | null {
  const sides = new Set(activeCombatants(ctx).map((c) => c.side));
  if (sides.size > 1) return null;
  const [winnerSide] = [...sides];
  return {
    type: "end",
    round: ctx.round,
    reason: winnerSide === undefined ? "everyone-down" : "victory",
    winnerSide: winnerSide ?? null,
  };
}

function createRolleandouFight(config: FightConfig): Fight {
  const error = validateFight(config.combatants);
  if (error) throw new Error(error);

  const { resume } = config;
  const maxRounds = (config.maxRounds ?? DEFAULT_MAX_ROUNDS) + (resume ? resume.round - 1 : 0);
  const ctx = createContext(config.combatants, createRng(config.seed));
  const standing = ctx.combatants.filter((c) => isActive(ctx, c));
  const order = resume
    ? resume.order
        .filter(({ id }) => standing.some((c) => c.id === id))
        .map(({ id, init }) => ({
          id,
          roll: { notation: "", total: init, detail: String(init) },
        }))
    : rollInitiative(
        ctx,
        standing.map((c) => c.id),
      );
  if (resume) {
    ctx.effects = structuredClone(resume.effects);
    for (const c of standing) recomputeMods(ctx, c.id);
  }
  const rerolls = ctx.events.splice(0);
  emit(ctx, {
    type: "start",
    round: 0,
    order,
    down: ctx.combatants.filter((c) => !isActive(ctx, c)).map((c) => c.id),
  });
  ctx.events.push(...rerolls);

  const all: CombatEvent[] = [];
  let ended: Extract<CombatEvent, { type: "end" }> | null = null;
  // Los turnos de esta ronda: en una pelea retomada, la primera solo tiene a los que faltan
  let lineup = resume?.pending ?? order.map((one) => one.id);
  let cursor = 0; // a quién le toca dentro de la ronda
  let roundOpen = false;

  const flush = (): CombatEvent[] => {
    const batch = ctx.events.splice(0);
    all.push(...batch);
    return batch;
  };
  const finish = (event: Extract<CombatEvent, { type: "end" }>) => {
    ended = event;
    emit(ctx, event);
  };

  // Si ya empieza decidida (por ejemplo, un bando entero con 0 HP), termina antes de la ronda 1
  ended = endEvent(ctx);
  if (ended) emit(ctx, ended);
  else ctx.round = resume?.round ?? 1;

  /** El huir de un combatiente: lo persigue el más veloz de los que quieren; gana si es más veloz. */
  const flee = (self: Combatant) => {
    const view = { combatants: activeCombatants(ctx), round: ctx.round };
    let pursuer: Combatant | null = null;
    for (const id of order.map((o) => o.id)) {
      const enemy = getCombatant(ctx, id);
      if (!isActive(ctx, enemy) || !wantsToPursue(enemy, self, view)) continue;
      if (!pursuer || maxOf(enemy, "v") > maxOf(pursuer, "v")) {
        pursuer = enemy;
      }
    }
    if (!pursuer) {
      ctx.status[self.id] = "fled";
      emit(ctx, {
        type: "flee",
        round: ctx.round,
        combatant: self.id,
        success: true,
        pursuer: null,
      });
      return;
    }
    const pursuerRoll = rollOf(pursuer, "v", ctx.rng);
    const fleeRoll = rollOf(self, "v", ctx.rng);
    emit(ctx, {
      type: "pursue",
      round: ctx.round,
      pursuer: pursuer.id,
      fleeing: self.id,
      pursuerRoll,
      fleeRoll,
    });
    const success = fleeRoll.total > pursuerRoll.total;
    if (success) ctx.status[self.id] = "fled";
    emit(ctx, { type: "flee", round: ctx.round, combatant: self.id, success, pursuer: pursuer.id });
  };

  /** La parte que elige quien ataca: la inteligencia la puntúa y deja lo que pensó en el registro. */
  const choosePart: ChoosePart = (roll, attacker, target) => {
    const { labels, ...scored } = scoreParts(roll, attacker, target);
    think(ctx, attacker.id, { topic: "part", scored, labels });
    return scored.choice;
  };

  const act = (self: Combatant, action: TurnAction) => {
    if (action.kind === "attack") {
      performAttack(ctx, self.id, action.target, action.attack);
    } else if (action.kind === "ability") {
      // Una habilidad que pide concentración solo se usa concentrado
      const ability = usableAbilities(ctx, self).find(
        (a) => a.id === action.abilityId && readyNow(ctx, self, a),
      );
      const valid = ability && targetsOf(ctx, self, ability).some((c) => c.id === action.target);
      if (ability && valid) castAbility(ctx, self, ability, action.target, choosePart);
    } else if (action.kind === "flee") {
      flee(self);
    } else if (action.kind === "surrender" && self.canSurrender) {
      ctx.status[self.id] = "surrendered";
      emit(ctx, { type: "surrender", round: ctx.round, combatant: self.id });
    }
  };

  /** Si ya se jugó la última ronda permitida, cierra la pelea por el tope. */
  const reachedCap = (): boolean => {
    const left = lineup.slice(cursor).some((id) => isActive(ctx, getCombatant(ctx, id)));
    if (ctx.round < maxRounds || left) return false;
    finish({ type: "end", round: ctx.round, reason: "round-cap", winnerSide: null });
    return true;
  };

  /** Busca a quien le toca; al cerrarse una ronda abre la siguiente (o cierra por el tope). */
  const nextActor = (): Combatant | null => {
    for (;;) {
      if (!roundOpen) {
        emit(ctx, { type: "round", round: ctx.round });
        roundOpen = true;
      }
      while (cursor < lineup.length) {
        const c = getCombatant(ctx, lineup[cursor++] as string);
        if (isActive(ctx, c)) return c;
      }
      if (reachedCap()) return null;
      ctx.round += 1;
      lineup = order.map((one) => one.id);
      cursor = 0;
      roundOpen = false;
    }
  };

  const state = (): FightState => ({
    final: ctx.combatants.map((c) => structuredClone(c)),
    status: { ...ctx.status },
    effects: structuredClone(ctx.effects),
  });

  const fight: Fight = {
    state,
    get done() {
      // Hasta entregar start y end (aunque ya esté decidida) todavía hay un next() por hacer
      return ended !== null && ctx.events.length === 0;
    },
    next() {
      if (ended === null) {
        const self = nextActor();
        if (self) {
          emit(ctx, { type: "turn", round: ctx.round, combatant: self.id });
          startTurnEffects(ctx, self);
          // Si el sangrado lo dejó fuera, no actúa
          if (isActive(ctx, self)) {
            const concentrating = chooseConcentration(ctx, self);
            if (concentrating) {
              think(ctx, self.id, { topic: "concentrate", scored: concentrating.scored });
              if (concentrating.scored.choice) {
                concentrate(ctx, self, concentrating.ability, chooseInterrupter);
              }
            }
          }
          // El ataque libre de la concentración también puede dejarlo fuera
          if (isActive(ctx, self)) {
            const scored = chooseAction(ctx, self);
            think(ctx, self.id, { topic: "turn", scored });
            act(self, scored.choice);
          }
          const over = endEvent(ctx);
          if (over) finish(over);
          else reachedCap();
        }
      }
      return flush();
    },
    result(): FightResult {
      while (ended === null) fight.next();
      flush();
      return {
        events: all,
        end: ended,
        rounds: ctx.round,
        ...state(),
      };
    },
  };
  return fight;
}

export const rolleandou: CombatSystem = { id: "rolleandou", createFight: createRolleandouFight };
