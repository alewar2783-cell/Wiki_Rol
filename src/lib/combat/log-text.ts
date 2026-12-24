import type { CombatEvent, DamageCause, Thought } from "@/engines/combat/events";
import type { FightResult } from "@/engines/combat/system";
import { ATTACK_STATS } from "@/engines/combat/types";
import type { StatRoll } from "@/engines/combat/dice";
import type { ActiveEffect } from "@/engines/combat/rolleandou/effects";
import { roundHalfUp } from "@/engines/combat/rng";
import type { TurnAction } from "@/engines/combat/rolleandou/ai";
import { esCombat } from "@/i18n/combat";
import { effectNumberText } from "@/lib/sheets/effects";

// El registro de una pelea en texto: una línea por cosa que pasó, con el desglose de las tiradas.

const t = esCombat.log;

// Tipado contra DamageCause: si el motor suma una causa y falta su texto, no compila
const damageCause: Record<DamageCause, string> = t.damageCause;

export type LogLine = {
  round: number;
  /** Ids de los combatientes que intervienen en la línea. */
  actors: string[];
  /** Sangría: 1 para «piensa» y las reacciones bajo su ataque, 2 para las de un contraataque. */
  depth: 0 | 1 | 2;
  text: string;
};

type Names = Record<string, string>;

const num = effectNumberText;

/** Puntaje con una cifra decimal y coma. */
const score = (value: number): string => {
  const rounded = Math.round(value * 10) / 10 || 0;
  return rounded.toFixed(1).replace(".", ",");
};

const rollText = (r: StatRoll): string => r.detail;

/** «+3», «−4» o «+20 %»: el signo siempre a la vista y el menos tipográfico. */
function signed(value: number, percent: boolean): string {
  const text = `${value < 0 ? "−" : "+"}${num(Math.abs(value))}`;
  return percent ? t.effectPercent(text) : text;
}

/** Lo que cambia un efecto, por ejemplo «V −4», «DMG +20 %» o «sangra 3 por turno». */
export function effectParts(
  modifiers: ActiveEffect["modifiers"],
  damagePerTurn: string | null,
): string[] {
  const parts = modifiers.map(
    (m) =>
      `${t.statLabel[m.stat]} ${signed(m.value, m.op === "percent")}${t.effectScope[m.appliesTo]}`,
  );
  // effects.ts siempre guarda el sangrado como un número ya redondeado, en texto
  if (damagePerTurn !== null) parts.push(t.effectBleed(num(Number(damagePerTurn))));
  return parts;
}

function turnOptionLabel(action: TurnAction, name: (id: string) => string): string {
  switch (action.kind) {
    case "attack":
      return t.turnAction.attack(name(action.target), t.attackKind[action.attack]);
    case "ability":
      return t.turnAction.ability(name(action.target));
    case "flee":
      return t.turnAction.flee;
    case "surrender":
      return t.turnAction.surrender;
    case "wait":
      return t.turnAction.wait;
  }
}

/** Todas las opciones que pensó la inteligencia, con la elegida marcada. */
function thoughtText(thought: Thought, name: (id: string) => string): string {
  const label = (option: unknown): string => {
    switch (thought.topic) {
      case "turn":
        return turnOptionLabel(option as TurnAction, name);
      case "defense":
        return t.defenseName[option as keyof typeof t.defenseName];
      case "tie-response":
        return t.tieOption[option as keyof typeof t.tieOption];
      case "interpose":
        return option === null
          ? t.interposeOption.nobody
          : t.interposeOption.someone(name(option as string));
      case "concentrate":
        return option ? t.concentrateOption.yes : t.concentrateOption.no;
      case "part":
        return thought.labels[option as number] ?? "";
    }
  };
  const chosen = label(thought.scored.choice);
  const used: string[] = [];
  return thought.scored.options
    .map((o) => {
      const text = label(o.option);
      // Marca solo la primera opción que coincide con la elegida
      const isChosen = text === chosen && !used.includes(text);
      if (isChosen) used.push(text);
      return t.thinkOption(isChosen, text, score(o.score), o.note);
    })
    .join(t.thinkSeparator);
}

type Line = {
  actors: string[];
  text: string;
  kind: "round" | "turn" | "attack" | "think" | "other";
};

function describe(event: CombatEvent, name: (id: string) => string): Line[] {
  const line = (actors: string[], text: string, kind: Line["kind"] = "other"): Line[] => [
    { actors, text, kind },
  ];
  switch (event.type) {
    case "start": {
      const order = event.order.map((o) => `${name(o.id)} (${rollText(o.roll)})`).join(", ");
      return [
        ...line(
          event.order.map((o) => o.id),
          t.start(order),
        ),
        ...event.down.flatMap((id) => line([id], t.startDown(name(id)))),
      ];
    }
    case "initiative-reroll":
      return line(
        event.rolls.map((r) => r.id),
        t.initiativeReroll(
          event.rolls.map((r) => `${name(r.id)} (${rollText(r.roll)})`).join(", "),
        ),
      );
    case "round":
      return line([], t.round(event.round), "round");
    case "turn":
      return line([event.combatant], t.turn(name(event.combatant)), "turn");
    case "think":
      return line([event.who], t.think(name(event.who), thoughtText(event, name)), "think");
    case "attack": {
      const stats = ATTACK_STATS[event.kind];
      const rolls = t.attackRolls(
        t.statRoll(t.statLabel[stats.speed], rollText(event.speed)),
        t.statRoll(t.statLabel[stats.damage], rollText(event.damage)),
      );
      const head = t.attackVerb[event.source](
        name(event.attacker),
        name(event.target),
        t.attackKind[event.kind],
      );
      // El daño con crítico puede traer decimales (multiplicadores): se muestra redondeado, como entra
      const crit = event.crit ? ` · ${t.crit(num(roundHalfUp(event.power)))}` : "";
      const withAbility = event.ability ? t.withAbility(event.ability) : "";
      return line(
        [event.attacker, event.target],
        `${head}${withAbility}: ${rolls}${crit}`,
        "attack",
      );
    }
    case "ability":
      return line(
        [event.who, event.target],
        t.ability(
          name(event.who),
          event.name,
          name(event.target),
          event.who === event.target,
          num(event.manaCost),
          num(event.manaAfter),
          event.usesLeft === null ? null : num(event.usesLeft),
        ),
      );
    case "concentrate":
      return line(
        [event.who],
        t.concentrate(name(event.who), event.ability, num(event.chance), event.success),
      );
    case "concentration-check":
      return line(
        [event.who],
        t.concentrationCheck(name(event.who), event.hit, num(event.chance), event.lost),
      );
    case "effect-roll":
      return line(
        [event.attacker, event.target],
        t.effectRoll(
          name(event.attacker),
          event.name,
          num(event.chance),
          event.success,
          event.picked,
          event.byAttacker,
        ),
      );
    case "reaction-exceeded":
      return line(
        [event.target, event.attacker],
        t.reactionExceeded(name(event.target), num(event.attackSpeed), num(event.reaction)) +
          (event.farOrReady ? t.reactionFarOrReady : ""),
      );
    case "interpose":
      return line(
        [event.interposer, event.target],
        t.interpose(
          name(event.interposer),
          name(event.target),
          rollText(event.roll),
          num(event.attackSpeed),
          event.reached,
        ),
      );
    case "defense": {
      const parts: string[] = [];
      if (event.vDef) parts.push(t.defenseV(rollText(event.vDef), num(event.attackSpeed)));
      if (event.dDef) parts.push(t.defenseD(rollText(event.dDef), num(event.attackPower)));
      let result: string = t.defenseResult[event.result];
      if (event.result === "partial" && event.partialTo && event.partialStat) {
        const to = event.partialTo === "attacker" ? event.attacker : event.defender;
        result = `${result}: ${t.partial(name(to), t.partialStat[event.partialStat])}`;
      }
      const verb = t.defenseVerb[event.defense];
      const defender = name(event.defender);
      const text = parts.length
        ? t.defense(defender, verb, parts.join(t.defenseJoin), result)
        : event.defense === "counter"
          ? t.defenseCounter(defender)
          : t.defenseNoRolls(defender, verb, result);
      return line([event.defender, event.attacker], text);
    }
    case "tie-response": {
      const v = num(event.tieV);
      const text =
        event.response === "improvised"
          ? t.tieResponse.improvised(name(event.defender), v)
          : t.tieResponse.weakBlock(
              name(event.defender),
              v,
              event.dDef ? rollText(event.dDef) : t.noRoll,
              num(event.damage ?? 0),
            );
      return line([event.defender, event.attacker], text);
    }
    case "exposed":
      return line(
        [event.defender, event.attacker],
        t.exposed(name(event.defender), name(event.attacker)),
      );
    case "counter":
      return line(
        [event.who, event.target],
        t.counter(
          name(event.who),
          name(event.target),
          t.attackKind[event.kind],
          event.free,
          num(event.vCounter),
          num(event.vAttack),
          event.first,
        ),
      );
    case "loop-round":
      return line(
        [event.attacker, event.defender],
        t.loopRound(
          event.n,
          name(event.attacker),
          rollText(event.attackerDamage) + (event.attackerCrit ? t.loopCrit : ""),
          name(event.defender),
          rollText(event.defenderDamage) + (event.defenderCrit ? t.loopCrit : ""),
        ),
      );
    case "pushed":
      return line([event.by, event.target], t.pushed(name(event.by), name(event.target)));
    case "effect-start":
      return line(
        [event.target],
        t.effectStart(
          name(event.target),
          event.name,
          effectParts(event.modifiers, event.damagePerTurn),
          event.turns,
          event.renewed,
        ),
      );
    case "effect-end":
      return line([event.target], t.effectEnd(name(event.target), event.name));
    case "damage":
      return line(
        [event.target, event.from],
        event.amount > 0 && event.cause === "bleed"
          ? t.bleed(name(event.target), num(event.amount), num(event.hpBefore), num(event.hpAfter))
          : event.amount > 0
            ? t.damage(
                name(event.target),
                num(event.amount),
                damageCause[event.cause],
                num(event.hpBefore),
                num(event.hpAfter),
              )
            : t.noDamage(name(event.target), num(event.hpAfter)),
      );
    case "down":
      return line([event.combatant], t.down(name(event.combatant)));
    case "flee": {
      const who = name(event.combatant);
      const text = !event.pursuer
        ? t.flee.escaped(who)
        : event.success
          ? t.flee.escapedPursued(who, name(event.pursuer))
          : t.flee.caught(who, name(event.pursuer));
      return line(event.pursuer ? [event.combatant, event.pursuer] : [event.combatant], text);
    }
    case "pursue":
      return line(
        [event.pursuer, event.fleeing],
        t.pursue(
          name(event.pursuer),
          name(event.fleeing),
          rollText(event.pursuerRoll),
          rollText(event.fleeRoll),
        ),
      );
    case "surrender":
      return line([event.combatant], t.surrender(name(event.combatant)));
    case "end":
      return line([], t.end[event.reason](event.round));
  }
}

/** A qué ataque pertenece un evento: (quién da, quién recibe) y si vale en los dos sentidos. */
function attackPair(event: CombatEvent): { from: string; to: string; both: boolean } | null {
  switch (event.type) {
    case "defense":
    case "tie-response":
    case "exposed":
      return { from: event.attacker, to: event.defender, both: false };
    case "reaction-exceeded":
      return { from: event.attacker, to: event.target, both: false };
    case "interpose":
      return { from: "", to: event.target, both: false };
    case "damage":
      return { from: event.from, to: event.target, both: false };
    case "loop-round":
      return { from: event.attacker, to: event.defender, both: true };
    case "pushed":
      return { from: event.by, to: event.target, both: true };
    default:
      return null;
  }
}

type OpenAttack = { attacker: string; target: string; depth: number };

/** Las líneas del registro, en orden, con la sangría de las reacciones bajo su ataque. */
export function logLines(events: CombatEvent[], names: Names): LogLine[] {
  const name = (id: string) => names[id] ?? id;
  const lines: LogLine[] = [];
  // Ataques abiertos (el original y los anidados): cada evento va bajo el que le corresponde
  let open: OpenAttack[] = [];
  for (const event of events) {
    if (event.type === "turn" || event.type === "round") open = [];
    let own = open[open.length - 1];
    if (event.type === "attack") {
      const depth = Math.min(event.depth, 2);
      open = open.filter((a) => a.depth < depth);
      own = { attacker: event.attacker, target: event.target, depth };
      open.push(own);
    } else {
      const pair = attackPair(event);
      if (pair) {
        let idx = -1;
        for (let i = open.length - 1; i >= 0; i--) {
          const a = open[i] as OpenAttack;
          const direct = a.target === pair.to && (pair.from === "" || a.attacker === pair.from);
          const reverse = pair.both && a.target === pair.from && a.attacker === pair.to;
          if (direct || reverse) {
            idx = i;
            break;
          }
        }
        // Lo que ya se resolvió (los ataques anidados de más adentro) se cierra
        if (idx >= 0) open = open.slice(0, idx + 1);
        own = open[open.length - 1];
      }
    }
    for (const l of describe(event, name)) {
      let depth: 0 | 1 | 2;
      if (l.kind === "round" || l.kind === "turn") depth = 0;
      else if (l.kind === "attack") depth = (own?.depth ?? 0) as 0 | 1 | 2;
      else if (event.type === "end" || event.type === "start" || event.type === "initiative-reroll")
        depth = 0;
      // Lo que pasa al empezar un turno (sangrado, efectos que terminan) no cuelga de ningún ataque
      else if (!own && (event.type === "effect-end" || event.type === "damage")) depth = 0;
      else depth = Math.min((own?.depth ?? 0) + 1, 2) as 1 | 2;
      lines.push({ round: event.round, actors: l.actors, depth, text: l.text });
    }
  }
  return lines;
}

/** Quién ganó (o cómo se cortó), en cuántas rondas y con qué HP terminó cada uno. */
export function fightSummary(
  result: FightResult,
  names: Names,
  sideNames: Record<number, string>,
): string[] {
  const { end } = result;
  const head =
    end.reason === "victory"
      ? t.summary.victory(
          (end.winnerSide !== null ? sideNames[end.winnerSide] : undefined) ??
            t.summary.sideFallback(end.winnerSide ?? 0),
          result.rounds,
        )
      : end.reason === "everyone-down"
        ? t.summary.everyoneDown(result.rounds)
        : t.summary.roundCap(result.rounds);
  const each = result.final.map((c) => {
    const line = t.summary.combatant(
      names[c.id] ?? c.name,
      num(c.hp),
      num(c.hpMax),
      t.summary.status[result.status[c.id] ?? "active"],
    );
    // Los efectos que siguen activos (sin repetir los que se partieron en grupos)
    const active = [...new Set((result.effects[c.id] ?? []).map((e) => e.name))];
    return active.length > 0 ? `${line}${t.summary.withEffects(active.join(", "))}` : line;
  });
  return [head, ...each];
}
