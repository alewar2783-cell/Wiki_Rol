import type { AbilityCombat } from "@/engines/combat/ability";
import type { ActiveEffect } from "@/engines/combat/rolleandou/effects";
import type { BasicAttackKind, Defense, StatKey } from "@/engines/combat/types";

// Combate en vivo: los datos de una pelea. Todo es JSON: se guarda tal cual en `live_combats.state`, que lee solo el GM.

export type LiveAbility = {
  id: string;
  name: string;
  text: string;
  /** Maná. */
  cost: number;
  /** Se usa como ataque; null, solo se anuncia (y gasta el maná). */
  attack: { kind: BasicAttackKind; mult: number; crit: number } | null;
  /** Lo que puede dejar si pega, ya escrito («Sangrado 50 %»): lo pone el GM a mano. */
  onHit: string;
  /** El GM se la ocultó a su jugador: nunca sale en su celular. */
  secret: boolean;
  /** Lo que hace en el motor, con los números ya puestos: para simular o que la app juegue el turno. */
  combat?: AbilityCombat | null | undefined;
  /** Los usos que le quedan (null: sin límite). Solo los cuenta la app cuando juega sola. */
  uses?: number | null | undefined;
};

/** Lo que un estado le cambia a sus dados («Velocidad −4»). A mano lo aplica el GM; la app, cuando juega sola. */
export type EffectMod = ActiveEffect["modifiers"][number];

export type LiveEffect = {
  name: string;
  /** Lo que saca al cerrar cada ronda. */
  damage: number;
  /** Cuántas rondas dura (null: hasta que lo quiten). */
  rounds: number | null;
  /** La ronda en que termina. */
  until: number | null;
  /** Qué personajes lo causaron y hasta cuándo dura lo que puso cada uno. */
  causes: Record<string, number | null>;
  mods?: EffectMod[] | undefined;
};

/** Algo que el GM anotó en un turno. Es solo suyo hasta que la muestra. */
export type TurnNote = {
  id: string;
  round: number;
  /** De quién era el turno. */
  who: string | null;
  text: string;
  shown: boolean;
};

/** Lo que el GM mostró de alguien que no es un personaje. */
export type Shown = { hp: "" | "words" | "numbers"; effects: boolean };

export type Fighter = {
  id: string;
  /** El pin de la mazmorra del que salió. Solo del GM: nunca va en la vista de un jugador. */
  pin?: string | null | undefined;
  /** Cómo lo nombra el celular. Cambia al ocultarlo o cambiarle el nombre: así no se sabe que es el mismo. */
  key: string;
  /** Su participación, si es el personaje de un jugador. */
  pj: string | null;
  name: string;
  /** El nombre que ven los jugadores; vacío, el suyo. */
  alias: string;
  /** El número entre los que se llaman igual. Se da recién cuando los jugadores lo ven. 0: no lleva. */
  num: number | null;
  side: "party" | "enemy";
  icon: string | null;
  tone: number;
  /** Los dados, sin variables: `1d20 + 3`. Vacío: no tiene. */
  stats: Record<StatKey, string>;
  /** Las que el GM le oculta a su jugador. */
  secretStats: StatKey[];
  secretHp: boolean;
  /** Su vida se guarda en su ficha (si la ficha la tiene cargada). */
  sheetHp: boolean;
  secretMana: boolean;
  hp: number;
  hpMax: number;
  mana: number;
  manaMax: number;
  abilities: LiveAbility[];
  init: number;
  hidden: boolean;
  /** Lejos o preparado: puede bloquear aunque el ataque supere su Reacción. */
  far: boolean;
  status: "in" | "out" | "fled" | "yielded";
  effects: LiveEffect[];
  /** Lo que sacó cada cierre de ronda, para mostrárselo a los jugadores recién con el próximo turno que vean. */
  charges: { round: number; amount: number; fell: boolean }[];
  show: Shown;
  used: { abilityId: string; round: number } | null;
  attackedRound: number | null;
};

export type NoticeTopic = "hp" | "numbers" | "effects" | "own";

/** Un aviso para los jugadores. */
export type Notice = {
  text: string;
  /** null: para todos. */
  to: string | null;
  except?: string | null;
  /** De qué enemigo habla: si el GM lo vuelve a tapar, el aviso se calla. */
  about?: string;
  topic?: NoticeTopic;
  /** La ronda desde la que se puede ver. */
  from?: number;
};

/** Lo que un jugador mandó como ataque; no cambia nada hasta que el GM lo acepta. */
export type Proposal = {
  pj: string;
  label: string;
  kind: BasicAttackKind;
  abilityId: string | null;
  cost: number;
  mult: number;
  targetId: string | null;
  speed: number;
  damage: number;
  crit: boolean;
};

export type AttackOrigin = "turn" | "counter" | "free" | "quick" | "extra" | "delayed";
/** En un empate al esquivar: golpe rápido o bloqueo débil. */
export type TieChoice = "quick" | "weak";

export type Blow = { target: string; amount: number; concentrated: boolean };
/** Un golpe que espera a que termine el contraataque. */
export type DelayedBlow = { from: string; target: string; damage: number; reason: string };
export type FollowUp =
  | { type: "again" }
  | {
      type: "attack";
      from: string;
      target: string;
      kind: BasicAttackKind;
      origin: AttackOrigin;
      allowed: Defense[];
      speed: number | null;
      /** Si no supera esta velocidad, el otro no llega a defenderse. */
      beats: number | null;
      later: DelayedBlow | null;
    };

export type Attack = {
  from: string;
  target: string | null;
  kind: BasicAttackKind;
  abilityId: string | null;
  cost: number;
  mult: number;
  critBonus: number;
  crit: boolean;
  speed: number;
  damage: number;
  allowed: Defense[];
  origin: AttackOrigin;
  defense: Defense | "none" | null;
  defSpeed: number | null;
  defDamage: number | null;
  tie: TieChoice | null;
  /** Los daños de la otra vuelta de golpes. */
  loop: { attacker: number; defender: number } | null;
  cover: { by: string; speed: number; arrives: boolean; for: string } | null;
  result: { reason: string; blows: Blow[]; next: FollowUp | null; nextText: string } | null;
  stack: DelayedBlow[];
  proposal: Proposal | null;
};

export type SummaryRow = {
  name: string;
  word: string;
  hp: number;
  max: number;
  hidden: boolean;
  pj: string | null;
};
export type SummaryNote = { round: number; who: string; text: string; shown: boolean };
/** Una nota mostrada, como la ven los jugadores. `who` null: el turno era de alguien que no conocen. */
export type PublicNote = { who: string | null; text: string };
export type Summary = {
  rounds: number;
  minutes: number;
  party: SummaryRow[];
  enemies: SummaryRow[];
  rested: boolean;
  /** Los estados «hasta quitarlo» con los que terminó cada personaje: siguen en la próxima pelea. */
  lasting: { pj: string; name: string; effects: { name: string; damage: number }[] }[];
  /** Lo que se anotó, con el nombre que ve el GM. */
  notes?: SummaryNote[] | undefined;
  /** Lo que ven los jugadores al terminar. */
  pub: {
    rounds: number;
    enemies: { name: string; word: string | null }[];
    notes?: PublicNote[] | undefined;
  } | null;
};

/** La sala de la mazmorra donde se armó la pelea. Solo del GM. */
export type FightOrigin = {
  dungeonId: string;
  floorId: string;
  roomId: string;
  room: string;
  /** Cuántos enemigos tiene cada pin: queda resuelto recién cuando cayeron todos. */
  pins: Record<string, number>;
};

export type Fight = {
  people: Fighter[];
  order: string[];
  turn: string | null;
  round: number;
  acted: string[];
  /** Los turnos que los jugadores vieron. */
  seen: { id: string; round: number }[];
  notices: Notice[];
  attack: Attack | null;
  /** Lo que pasó en el último cierre de ronda. */
  closing: {
    ended: { id: string; name: string }[];
    damages: { id: string; amount: number; name: string; fell: boolean }[];
  } | null;
  proposal: Proposal | null;
  startedAt: number;
  notes?: TurnNote[] | undefined;
  summary: Summary | null;
  origin?: FightOrigin | null | undefined;
};
