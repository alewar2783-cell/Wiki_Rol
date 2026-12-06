import type { StatRoll } from "./dice";
import type { ActiveEffect } from "./rolleandou/effects";
import type { Scored, TurnAction } from "./rolleandou/ai";
import type { BasicAttackKind, Defense } from "./types";

// Los eventos de una pelea. Cada uno lleva los ids, las tiradas y los números que hacen falta para
// escribir su línea del registro (y para las estadísticas) sin volver a calcular nada.

export type CombatantStatus = "active" | "down" | "fled" | "surrendered";

/** De dónde sale un ataque: el turno, un contraataque, uno gratis, un improvisado o un ataque extra. */
export type AttackSource =
  "turn" | "counter" | "free-counter" | "improvised" | "extra" | "interrupt";

/** Cómo entró un daño. */
export type DamageCause =
  "unguarded" | "hit" | "tie" | "block" | "weak-block" | "deflect" | "loop" | "bleed";

/** Cómo salió una defensa. */
export type DefenseResult =
  "avoided" | "hit" | "tie" | "blocked" | "reduced" | "exposed" | "partial" | "loop" | "counter";

/** Lo que pensó la inteligencia, con todas sus opciones puntuadas. */
export type Thought =
  | { topic: "turn"; scored: Scored<TurnAction> }
  | { topic: "defense"; scored: Scored<Defense> }
  | { topic: "tie-response"; scored: Scored<"improvised" | "weakBlock"> }
  | { topic: "interpose"; scored: Scored<string | null> }
  | { topic: "concentrate"; scored: Scored<boolean> }
  /** La parte del cuerpo que eligió el atacante: la opción es el índice y `labels` sus nombres. */
  | { topic: "part"; scored: Scored<number>; labels: string[] };

export type CombatEvent =
  | {
      type: "start";
      round: number;
      /** Orden final de iniciativa, con la primera tirada de cada uno. */
      order: { id: string; roll: StatRoll }[];
      /** Los que empiezan con 0 HP: fuera de combate desde el principio. */
      down: string[];
    }
  | { type: "initiative-reroll"; round: number; rolls: { id: string; roll: StatRoll }[] }
  | { type: "round"; round: number }
  | { type: "turn"; round: number; combatant: string }
  | ({ type: "think"; round: number; who: string } & Thought)
  | {
      type: "attack";
      round: number;
      attacker: string;
      target: string;
      kind: BasicAttackKind;
      source: AttackSource;
      depth: number;
      speed: StatRoll;
      damage: StatRoll;
      crit: boolean;
      /** El daño con el crítico ya aplicado (lo que se compara en la defensa). */
      power: number;
      /** El nombre de la habilidad con la que se ataca; ausente en un ataque básico. */
      ability?: string;
    }
  | {
      type: "ability";
      round: number;
      who: string;
      abilityId: string;
      name: string;
      target: string;
      manaCost: number;
      manaBefore: number;
      manaAfter: number;
      /** Usos que le quedan después de este; null = sin límite. */
      usesLeft: number | null;
    }
  | {
      type: "concentrate";
      round: number;
      who: string;
      /** La habilidad que quiere usar. */
      ability: string;
      /** Probabilidad (1 a 100). */
      chance: number;
      success: boolean;
    }
  | {
      type: "concentration-check";
      round: number;
      who: string;
      /** El ataque recibido le pegó (daño, aunque sea 0 por un bloqueo). */
      hit: boolean;
      /** Probabilidad (1 a 100) de perder la concentración. */
      chance: number;
      lost: boolean;
    }
  | {
      type: "effect-roll";
      round: number;
      /** Quien usó la habilidad. */
      attacker: string;
      target: string;
      /** La habilidad de la que sale la tirada. */
      name: string;
      /** Probabilidad (1 a 100). */
      chance: number;
      success: boolean;
      /** La opción que salió (su nombre); null si la tirada falló. */
      picked: string | null;
      /** La opción la eligió quien atacó (no el azar). */
      byAttacker: boolean;
    }
  | {
      type: "reaction-exceeded";
      round: number;
      attacker: string;
      target: string;
      attackSpeed: number;
      /** 2 × la V máxima del defensor. */
      reaction: number;
      /** Con «Lejos o preparado» todavía puede Bloquear. */
      farOrReady: boolean;
    }
  | {
      type: "interpose";
      round: number;
      interposer: string;
      target: string;
      roll: StatRoll;
      attackSpeed: number;
      reached: boolean;
    }
  | {
      type: "defense";
      round: number;
      defender: string;
      attacker: string;
      defense: Defense;
      /** Tirada de V del defensor (Esquivar y Desviar); null si no tiró V. */
      vDef: StatRoll | null;
      /** Tirada de daño del defensor (Bloquear y Desviar); null si no tiró daño. */
      dDef: StatRoll | null;
      attackSpeed: number;
      attackPower: number;
      result: DefenseResult;
      /** Desviar parcial: quién recibe la parte y qué stat la decidió (V = «Empujado»); si no, null. */
      partialTo: "defender" | "attacker" | null;
      partialStat: "v" | "d" | null;
    }
  | {
      type: "tie-response";
      round: number;
      defender: string;
      attacker: string;
      response: "improvised" | "weakBlock";
      /** La V con la que empataron. */
      tieV: number;
      /** Bloqueo débil: la tirada de daño del defensor (se usa la mitad). */
      dDef: StatRoll | null;
      /** Bloqueo débil: el daño que entra. */
      damage: number | null;
    }
  | { type: "exposed"; round: number; defender: string; attacker: string }
  | {
      type: "counter";
      round: number;
      who: string;
      target: string;
      kind: BasicAttackKind;
      /** Gratis tras Desviar con éxito (no hay chequeo de «primero»). */
      free: boolean;
      /** Va antes que el ataque original (V ≥ 1,7 × V del ataque). */
      first: boolean;
      vCounter: number;
      vAttack: number;
    }
  | {
      type: "loop-round";
      round: number;
      n: number;
      attacker: string;
      defender: string;
      attackerDamage: StatRoll;
      attackerCrit: boolean;
      attackerPower: number;
      defenderDamage: StatRoll;
      defenderCrit: boolean;
      defenderPower: number;
    }
  | {
      type: "pushed";
      round: number;
      target: string;
      by: string;
    }
  | {
      type: "damage";
      round: number;
      target: string;
      from: string;
      amount: number;
      cause: DamageCause;
      hpBefore: number;
      hpAfter: number;
    }
  | {
      type: "effect-start";
      round: number;
      target: string;
      name: string;
      /** Turnos propios que dura; null = hasta el final de la pelea. */
      turns: number | null;
      modifiers: ActiveEffect["modifiers"];
      damagePerTurn: string | null;
      /** La misma fuente ya estaba activa: se reinicia en vez de apilarse. */
      renewed: boolean;
    }
  | { type: "effect-end"; round: number; target: string; name: string }
  | { type: "down"; round: number; combatant: string }
  | {
      type: "flee";
      round: number;
      combatant: string;
      success: boolean;
      /** Quién lo persigue; null si nadie decidió perseguirlo. */
      pursuer: string | null;
    }
  | {
      type: "pursue";
      round: number;
      pursuer: string;
      fleeing: string;
      pursuerRoll: StatRoll;
      fleeRoll: StatRoll;
    }
  | { type: "surrender"; round: number; combatant: string }
  | {
      type: "end";
      round: number;
      reason: "victory" | "everyone-down" | "round-cap";
      winnerSide: number | null;
    };
