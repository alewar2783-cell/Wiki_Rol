import type { CombatEvent } from "@/engines/combat/events";
import type { ActiveEffect } from "@/engines/combat/rolleandou/effects";
import { rolleandou, validateFight } from "@/engines/combat/rolleandou/fight";
import type { FightResult, FightState, Resume } from "@/engines/combat/system";
import type { Combatant, StatKey } from "@/engines/combat/types";
import { esLiveCombat } from "@/i18n/live-combat";
import { fightSummary, type LogLine, logLines } from "@/lib/combat/log-text";
import {
  activeEffects,
  attacksOf,
  changeHp,
  get,
  isUp,
  nameOf,
  putEffect,
  roundOf,
  see,
  setStatus,
} from "./fight";
import type { EffectMod, Fight, Fighter, LiveEffect } from "./types";

// El puente entre la pelea en curso y el motor del Simulador: que la app juegue un turno, o todo lo que falta. Nada de
// esto cambia la pelea por sí solo: da un resultado para revisar, y `applyOutcome` lo pasa a la pelea si el GM acepta.
//
// Una diferencia entre los dos: en la pelea los estados sacan vida al cerrar la ronda; en el motor, al empezar el turno
// de quien los tiene. La cantidad de veces es la misma.

const LIVE = "live:";
const PARTY = 0;
const ENEMIES = 1;

/** Lo que cambia para uno. Las diferencias se aplican sobre lo que tenga en ese momento. */
export type OutcomeRow = {
  id: string;
  hpFrom: number;
  hp: number;
  manaSpent: number;
  /** Las habilidades que usó. */
  used: string[];
  status: Fighter["status"];
  effects: { name: string; damage: number; rounds: number | null; mods: EffectMod[] }[];
};
export type Outcome = {
  rows: OutcomeRow[];
  /** Quién le puso cada estado a quién: solo personajes de jugadores. */
  causes: { target: string; effect: string; pj: string }[];
} & (
  | { kind: "turn"; actor: string }
  /** `round`: la ronda en la que queda la pelea. */
  | { kind: "fight"; round: number }
);

const toCombatant = (f: Fight, c: Fighter): Combatant => {
  const attacks = attacksOf(c);
  return {
    id: c.id,
    name: nameOf(f, c),
    side: c.side === "party" ? PARTY : ENEMIES,
    stats: Object.fromEntries(
      Object.entries(c.stats).map(([key, dice]) => [key, dice || "0"]),
    ) as Record<StatKey, string>,
    vars: {},
    hp: c.hp,
    hpMax: c.hpMax,
    mana: c.mana,
    manaMax: c.manaMax,
    attacks: attacks.length > 0 ? attacks : ["unarmed"],
    abilities: c.abilities.flatMap((one) =>
      one.combat
        ? [
            {
              id: one.id,
              name: one.name,
              manaCost: one.cost,
              usesLeft: one.uses ?? null,
              enabled: true,
              combat: one.combat,
            },
          ]
        : [],
    ),
    personality: "balanced",
    farOrReady: c.far,
    canSurrender: true,
  };
};

/** `bleeding`: los estados sacan vida y vencen; en un solo turno no, porque eso lo hace el cierre de la ronda. */
const toEffects = (f: Fight, c: Fighter, bleeding: boolean): ActiveEffect[] =>
  activeEffects(c, f.round).map((one, index) => ({
    key: `${LIVE}${index}`,
    name: one.name,
    modifiers: one.mods ?? [],
    damagePerTurn: bleeding && one.damage > 0 ? String(one.damage) : null,
    turnsLeft: bleeding && one.until !== null ? one.until - f.round : null,
  }));

/** Quiénes faltan en esta ronda: el del turno, los que siguen y, al final, los que quedaron salteados. */
function pendingOf(f: Fight): string[] {
  const at = f.turn ? f.order.indexOf(f.turn) : 0;
  return [...f.order.slice(at), ...f.order.slice(0, Math.max(0, at))].filter(
    (id) => isUp(get(f, id)) && (id === f.turn || !f.acted.includes(id)),
  );
}

function configOf(f: Fight, seed: number, bleeding: boolean) {
  const standing = f.people.filter(isUp);
  const resume: Resume = {
    round: f.round,
    order: f.order.flatMap((id) => {
      const c = get(f, id);
      return c ? [{ id, init: c.init }] : [];
    }),
    pending: pendingOf(f),
    effects: Object.fromEntries(standing.map((c) => [c.id, toEffects(f, c, bleeding)])),
  };
  return { combatants: standing.map((c) => toCombatant(f, c)), seed, resume };
}

const STATUS = { active: "in", down: "out", fled: "fled", surrendered: "yielded" } as const;

/** Los estados con el mismo nombre son uno solo en la pelea. */
function joinEffects(
  effects: ActiveEffect[],
  roundsOf: (one: ActiveEffect) => number | null,
): OutcomeRow["effects"] {
  return [...Map.groupBy(effects, (one) => one.name)].map(([name, same]) => {
    const rounds = same.map(roundsOf);
    return {
      name,
      damage: same.reduce((sum, one) => sum + Math.max(0, Number(one.damagePerTurn ?? 0)), 0),
      rounds: rounds.includes(null) ? null : Math.max(...rounds.map((one) => one ?? 0)),
      mods: same.flatMap((one) => one.modifiers).slice(0, MAX_MODS),
    };
  });
}
const MAX_MODS = 30;

function rowsOf(
  f: Fight,
  state: FightState,
  events: CombatEvent[],
  effectsOf: (id: string, effects: ActiveEffect[]) => OutcomeRow["effects"],
): OutcomeRow[] {
  return state.final.map((end) => {
    const c = get(f, end.id)!;
    return {
      id: c.id,
      hpFrom: c.hp,
      hp: Math.max(0, Math.round(end.hp)),
      manaSpent: Math.max(0, Math.round(c.mana - end.mana)),
      used: events.flatMap((one) =>
        one.type === "ability" && one.who === c.id ? [one.abilityId] : [],
      ),
      status: STATUS[state.status[c.id] ?? "active"],
      effects: effectsOf(c.id, state.effects[c.id] ?? []),
    };
  });
}

const causesOf = (f: Fight, events: CombatEvent[]): Outcome["causes"] =>
  events.flatMap((one) => {
    if (one.type !== "effect-roll" || !one.picked) return [];
    const pj = get(f, one.attacker)?.pj;
    return pj ? [{ target: one.target, effect: one.picked, pj }] : [];
  });

const namesOf = (f: Fight) => Object.fromEntries(f.people.map((c) => [c.id, nameOf(f, c)]));

// ── Un turno ─────────────────────────────────────────────────────────────────────────────────────────────────────

export type PlayedTurn = { outcome: Outcome; lines: LogLine[] };

/** Lo que haría en su turno quien lo tiene ahora. Un texto si no se puede. */
export function playTurn(f: Fight, seed: number): PlayedTurn | string {
  const actor = get(f, f.turn);
  if (!isUp(actor)) return esLiveCombat.sim.nobody;
  const config = configOf(f, seed, false);
  const problem = validateFight(config.combatants);
  if (problem) return problem;
  const fight = rolleandou.createFight(config);
  const events = fight.next();
  const acted = (id: string) => id === actor.id || f.acted.includes(id);
  const rows = rowsOf(f, fight.state(), events, (id, effects) =>
    joinEffects(
      effects.filter((one) => !one.key.startsWith(LIVE)),
      // A quien ya actuó, lo que no saca vida lo acompaña desde la ronda que viene
      (one) =>
        one.turnsLeft === null
          ? null
          : Math.max(1, one.turnsLeft + (one.damagePerTurn === null && acted(id) ? 1 : 0)),
    ),
  );
  const told = events.filter(
    ({ type }) => !["start", "round", "turn", "think", "end"].includes(type),
  );
  return {
    outcome: { kind: "turn", actor: actor.id, rows, causes: causesOf(f, events) },
    lines: logLines(told, namesOf(f)),
  };
}

// ── Lo que falta de la pelea ─────────────────────────────────────────────────────────────────────────────────────

export type Simulation = {
  seed: number;
  result: FightResult;
  /** Cada ronda nueva y cuántos turnos se jugaron antes: ahí se puede cortar y seguir a mano. */
  cuts: Map<number, number>;
};

/** Juega sola todo lo que falta. Un texto si no se puede. */
export function simulate(f: Fight, seed: number): Simulation | string {
  const config = configOf(f, seed, true);
  const problem = validateFight(config.combatants);
  if (problem) return problem;
  const fight = rolleandou.createFight(config);
  const cuts = new Map<number, number>();
  for (let turns = 0; !fight.done; turns += 1)
    for (const event of fight.next())
      if (event.type === "round" && event.round > f.round) cuts.set(event.round, turns);
  return { seed, result: fight.result(), cuts };
}

/** Cómo queda todo: al terminar (`null`) o al empezar una ronda. */
export function outcomeOf(f: Fight, sim: Simulation, round: number | null): Outcome {
  let state: FightState = sim.result;
  let { events } = sim.result;
  const turns = round === null ? undefined : sim.cuts.get(round);
  if (turns !== undefined) {
    // La misma semilla da la misma pelea: se vuelve a jugar hasta ese momento
    const fight = rolleandou.createFight(configOf(f, sim.seed, true));
    events = [];
    for (let i = 0; i < turns; i += 1) events.push(...fight.next());
    state = fight.state();
  }
  return {
    kind: "fight",
    round: turns === undefined || round === null ? sim.result.rounds : round,
    rows: rowsOf(f, state, events, (_, effects) =>
      joinEffects(
        effects.filter((one) => one.turnsLeft !== 0),
        (one) => one.turnsLeft,
      ),
    ),
    causes: causesOf(f, events),
  };
}

const headlineOf = ({ result }: Simulation): string => {
  const { winnerSide } = result.end;
  if (winnerSide === PARTY) return esLiveCombat.sim.partyWins(result.rounds);
  if (winnerSide === ENEMIES) return esLiveCombat.sim.enemiesWin(result.rounds);
  return fightSummary(result, {}, {})[0] ?? "";
};

export const simulationText = (f: Fight, sim: Simulation) => ({
  headline: headlineOf(sim),
  lines: logLines(
    sim.result.events.filter(({ type }) => type !== "start"),
    namesOf(f),
  ),
  names: namesOf(f),
});

// ── Pasarlo a la pelea ───────────────────────────────────────────────────────────────────────────────────────────

/** Aplica el resultado (quizás corregido por el GM). Los avisos a los jugadores salen de las mismas funciones de siempre. */
export function applyOutcome(f: Fight, outcome: Outcome) {
  f.attack = null;
  if (outcome.kind === "fight") {
    f.round = Math.max(f.round, outcome.round);
    f.closing = null;
    f.proposal = null;
    // Los cierres quedan incluidos en la vida que se aplica
    for (const c of f.people) c.charges = [];
  } else if (f.proposal && f.proposal.pj === get(f, outcome.actor)?.pj) f.proposal = null;

  for (const row of outcome.rows) {
    const c = get(f, row.id);
    if (!c) continue;
    changeHp(f, [c.id], row.hp - row.hpFrom);
    c.mana = Math.max(0, c.mana - row.manaSpent);
    for (const ability of c.abilities) {
      const times = row.used.filter((id) => id === ability.id).length;
      if (times > 0 && typeof ability.uses === "number")
        ability.uses = Math.max(0, ability.uses - times);
    }
    applyEffects(f, c, row, outcome);
    // El GM pudo corregir la vida de uno que caía
    const status = row.status === "out" && c.hp > 0 ? "in" : row.status;
    if (c.status !== status && !(status === "in" && c.hp <= 0)) setStatus(f, c.id, status);
  }

  if (outcome.kind === "turn") {
    const c = get(f, outcome.actor);
    const used = outcome.rows.find((row) => row.id === outcome.actor)?.used.at(-1);
    if (c) {
      c.attackedRound = roundOf(f, c);
      if (used) c.used = { abilityId: used, round: roundOf(f, c) };
    }
    return;
  }
  f.acted = [];
  f.turn = f.order.find((id) => isUp(get(f, id))) ?? f.turn;
  see(f);
}

function applyEffects(f: Fight, c: Fighter, row: OutcomeRow, outcome: Outcome) {
  const before = activeEffects(c, f.round);
  if (outcome.kind === "fight") c.effects = [];
  for (const { name, damage, rounds, mods } of row.effects) {
    const old = c.effects.find((one) => one.name === name) ?? before.find((e) => e.name === name);
    const until = rounds === null ? null : f.round + rounds;
    const causes = outcome.causes.filter((one) => one.target === c.id && one.effect === name);
    if (outcome.kind === "fight" && old) {
      // Lo que ya tenía sigue, sin volver a avisarle a nadie
      const kept: LiveEffect = { name, damage, rounds, until, causes: old.causes, mods };
      c.effects.push(kept);
    } else {
      putEffect(f, [c.id], { name, damage, mods }, rounds, causes.at(-1)?.pj ?? null);
    }
    const now = c.effects.find((one) => one.name === name);
    if (now) for (const { pj } of causes) now.causes[pj] = until;
  }
}
