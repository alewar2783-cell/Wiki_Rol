import type { Rng } from "../dice/roll-die";
import { type DiceTerm, type Node, parseFormula, variablesOf } from "../formula/parse";
import { rollStat } from "./dice";
import { blockDamage, deflect } from "./rolleandou/defenses";
import { distOf } from "./stats";
import {
  ALL_DEFENSES,
  ATTACK_STATS,
  type BasicAttackKind,
  type Combatant,
  type Defense,
  defenseDamageStat,
  type StatKey,
} from "./types";

// Probabilidades para la inteligencia: la distribución de cada stat y qué se espera de cada defensa.
// Es una estimación para decidir, no la pelea: ignora el crítico y la Reacción.

/** Una distribución de probabilidad: `values` ordenados de menor a mayor, `probs` suma 1. */
export type Dist = { values: number[]; probs: number[]; exact: boolean };

/** Hasta este soporte (valores distintos) la distribución se calcula exacta. */
export const MAX_EXACT_SUPPORT = 400;
/** Tiradas para estimar una distribución que no se puede calcular exacta. */
export const SAMPLE_SIZE = 2000;
/** Un término kh/kl se enumera solo si tiene hasta tantos dados y tantas combinaciones. */
const MAX_ENUM_DICE = 6;
const MAX_ENUM_COMBOS = 200_000;
/** Desviar cruza cuatro distribuciones: cada una se adelgaza a tantos valores. */
const DEFLECT_SUPPORT = 20;
const WORST_PERCENTILE = 0.9;

function fromMap(map: Map<number, number>, exact: boolean): Dist {
  const values = [...map.keys()].sort((a, b) => a - b);
  return { values, probs: values.map((v) => map.get(v) as number), exact };
}

/** La distribución que vale siempre lo mismo. */
export function point(value: number): Dist {
  return { values: [value], probs: [1], exact: true };
}

/** Suma (o resta) de dos distribuciones independientes; null si el soporte pasa del límite. */
function combine(a: Dist, b: Dist, sign: 1 | -1): Dist | null {
  const map = new Map<number, number>();
  a.values.forEach((x, i) => {
    b.values.forEach((y, j) => {
      const value = x + sign * y;
      map.set(value, (map.get(value) ?? 0) + (a.probs[i] as number) * (b.probs[j] as number));
    });
  });
  return map.size > MAX_EXACT_SUPPORT ? null : fromMap(map, true);
}

function uniformDie(sides: number): Dist {
  return {
    values: Array.from({ length: sides }, (_, i) => i + 1),
    probs: Array.from({ length: sides }, () => 1 / sides),
    exact: true,
  };
}

/** Un término NdX (con kh/kl opcional) exacto, o null si es demasiado grande. */
function diceTermDist(term: DiceTerm): Dist | null {
  if (term.sides > MAX_EXACT_SUPPORT) return null;
  if (!term.keep) {
    const die = uniformDie(term.sides);
    let total = die;
    for (let i = 1; i < term.count; i++) {
      const next = combine(total, die, 1);
      if (!next) return null;
      total = next;
    }
    return total;
  }
  // kh/kl: se enumeran todas las tiradas posibles (solo si son pocas)
  if (term.count > MAX_ENUM_DICE || term.sides ** term.count > MAX_ENUM_COMBOS) return null;
  const { mode, count: keepCount } = term.keep;
  const map = new Map<number, number>();
  const weight = 1 / term.sides ** term.count;
  const rolled: number[] = [];
  const walk = () => {
    if (rolled.length === term.count) {
      const sorted = [...rolled].sort((a, b) => (mode === "highest" ? b - a : a - b));
      const sum = sorted.slice(0, keepCount).reduce((s, v) => s + v, 0);
      map.set(sum, (map.get(sum) ?? 0) + weight);
      return;
    }
    for (let face = 1; face <= term.sides; face++) {
      rolled.push(face);
      walk();
      rolled.pop();
    }
  };
  walk();
  return fromMap(map, true);
}

/** La distribución exacta de un árbol de sumas y restas de dados, números y variables; si no, null. */
export function exactDist(node: Node, vars: Record<string, number>): Dist | null {
  switch (node.type) {
    case "number":
      return point(node.value);
    case "variable":
      return point(vars[node.name] as number);
    case "dice":
      return diceTermDist(node);
    case "negate": {
      const inner = exactDist(node.arg, vars);
      return inner && combine(point(0), inner, -1);
    }
    case "binary": {
      if (node.op !== "+" && node.op !== "-") return null;
      const left = exactDist(node.left, vars);
      const right = left && exactDist(node.right, vars);
      return left && right && combine(left, right, node.op === "+" ? 1 : -1);
    }
    case "call":
      return null;
  }
}

/**
 * La distribución de una notación. Exacta mientras el soporte no pase de MAX_EXACT_SUPPORT;
 * si pasa (o la fórmula no es de sumas y restas), se estima con SAMPLE_SIZE tiradas.
 * Vacía o inválida → siempre 0.
 */
export function distributionOf(notation: string, vars: Record<string, number>, rng: Rng): Dist {
  const parsed = parseFormula(notation, { dice: true });
  // Inválida o con una variable que no existe: la tirada da 0 (como rollStat)
  if (!parsed.ok || variablesOf(parsed.value).some((name) => vars[name] === undefined))
    return point(0);
  return exactDist(parsed.value, vars) ?? sampledDist(() => rollStat(notation, vars, rng).total);
}

/** La distribución estimada con SAMPLE_SIZE tiradas. */
export function sampledDist(roll: () => number): Dist {
  const map = new Map<number, number>();
  for (let i = 0; i < SAMPLE_SIZE; i++) {
    const total = roll();
    map.set(total, (map.get(total) ?? 0) + 1 / SAMPLE_SIZE);
  }
  return fromMap(map, false);
}

/** La distribución de f(valor): los valores que quedan iguales juntan su probabilidad. */
export function mapDist(dist: Dist, f: (value: number) => number): Dist {
  const map = new Map<number, number>();
  dist.values.forEach((value, i) => {
    const mapped = f(value);
    map.set(mapped, (map.get(mapped) ?? 0) + (dist.probs[i] as number));
  });
  return fromMap(map, dist.exact);
}

/** Probabilidad de que `a` gane, empate o pierda contra `b` (independientes). */
export function compare(a: Dist, b: Dist): { win: number; tie: number; lose: number } {
  const result = { win: 0, tie: 0, lose: 0 };
  a.values.forEach((x, i) => {
    b.values.forEach((y, j) => {
      const p = (a.probs[i] as number) * (b.probs[j] as number);
      if (x > y) result.win += p;
      else if (x === y) result.tie += p;
      else result.lose += p;
    });
  });
  return result;
}

/** El valor esperado de f(valor) sobre la distribución. */
export function expected(dist: Dist, f: (value: number) => number): number {
  return dist.values.reduce((sum, v, i) => sum + f(v) * (dist.probs[i] as number), 0);
}

/** Junta valores vecinos hasta quedar con `max` (cada grupo con igual masa, valor = promedio). */
function thin(dist: Dist, max: number): Dist {
  if (dist.values.length <= max) return dist;
  type Group = { mass: number; sum: number };
  const groups: Group[] = Array.from({ length: max }, () => ({ mass: 0, sum: 0 }));
  let before = 0;
  dist.values.forEach((value, i) => {
    const p = dist.probs[i] as number;
    const group = groups[Math.min(max - 1, Math.floor((before + p / 2) * max))] as Group;
    group.mass += p;
    group.sum += value * p;
    before += p;
  });
  const map = new Map<number, number>();
  for (const { mass, sum } of groups) {
    if (mass > 0) {
      const value = Math.round(sum / mass);
      map.set(value, (map.get(value) ?? 0) + mass);
    }
  }
  return fromMap(map, false);
}

export type DefenseOutlook = {
  defense: Defense;
  expectedTaken: number;
  /** El daño del percentil 90: lo que se come en un mal día. */
  worstLikelyTaken: number;
  expectedDealt: number;
  exact: boolean;
};

/** Lo que se acumula de una defensa: probabilidad por daño que entra, y daño que sale esperado. */
type Tally = { taken: Map<number, number>; dealt: number };

function addTaken(tally: Tally, taken: number, weight: number): void {
  tally.taken.set(taken, (tally.taken.get(taken) ?? 0) + weight);
}

function worstLikely(taken: Map<number, number>): number {
  const sorted = [...taken.entries()].sort((a, b) => a[0] - b[0]);
  let cumulative = 0;
  // El último siempre llega a 1 (con un margen por los decimales), así que el bucle devuelve
  for (const [value, weight] of sorted) {
    cumulative += weight;
    if (cumulative >= WORST_PERCENTILE - 1e-9) return value;
  }
  /* c8 ignore next */
  return 0;
}

/** Recorre todas las combinaciones de las distribuciones con su probabilidad conjunta. */
function forEachCombo(dists: Dist[], visit: (values: number[], weight: number) => void): void {
  const values: number[] = [];
  const walk = (level: number, weight: number) => {
    const dist = dists[level];
    if (!dist) return visit(values, weight);
    dist.values.forEach((v, i) => {
      values[level] = v;
      walk(level + 1, weight * (dist.probs[i] as number));
    });
  };
  walk(0, 1);
}

/**
 * Lo que se espera de cada defensa del defensor ante un ataque básico (estimación para la IA).
 * Devuelve las cuatro: la IA descarta las que el combatiente no tiene permitidas.
 */
export function defenseOutlook(
  attacker: Combatant,
  kind: BasicAttackKind,
  defender: Combatant,
  rng: Rng,
): DefenseOutlook[] {
  const dist = (c: Combatant, stat: StatKey) => distOf(c, stat, rng);
  const attack = ATTACK_STATS[kind];
  const raw = [
    dist(defender, "v"),
    dist(defender, defenseDamageStat(defender)),
    dist(attacker, attack.speed),
    dist(attacker, attack.damage),
  ];

  // Daño esperado del contraataque libre: el mejor ataque básico del defensor contra el atacante
  const counterDealt = defender.attacks.reduce(
    (best, a) =>
      Math.max(
        best,
        expected(dist(defender, ATTACK_STATS[a].damage), (v) => v),
      ),
    0,
  );

  const outlookFor = (defense: Defense, support: number): DefenseOutlook => {
    const parts = raw.map((d) => thin(d, support));
    const exact = parts.every((d) => d.exact);
    const [vDef, dDef, vAtk, dAtk] = parts as [Dist, Dist, Dist, Dist];
    const tally: Tally = { taken: new Map(), dealt: 0 };

    if (defense === "dodge") {
      // V contra V: ganar evita; perder = golpe entero; empate = bloqueo débil (DJ a la mitad).
      // Las tiradas de V y de daño son independientes: se pesa cada rama una sola vez.
      const { win, tie, lose } = compare(vDef, vAtk);
      addTaken(tally, 0, win);
      dAtk.values.forEach((da, i) => addTaken(tally, da, lose * (dAtk.probs[i] as number)));
      if (tie > 0)
        forEachCombo([dDef, dAtk], ([dd, da], w) =>
          addTaken(tally, blockDamage((dd as number) / 2, da as number), tie * w),
        );
    } else if (defense === "block") {
      forEachCombo([dDef, dAtk], ([dd, da], weight) =>
        addTaken(tally, blockDamage(dd as number, da as number), weight),
      );
    } else if (defense === "counter") {
      // Se come el golpe entero y devuelve el suyo
      forEachCombo([dAtk], ([da], weight) => {
        addTaken(tally, da as number, weight);
        tally.dealt += weight * counterDealt;
      });
    } else {
      forEachCombo([vDef, dDef, vAtk, dAtk], ([vd, dd, va, da], weight) => {
        const result = deflect({
          vDef: vd as number,
          dDef: dd as number,
          vAtk: va as number,
          dAtk: da as number,
        });
        if (result.kind === "exposed") addTaken(tally, 2 * (da as number), weight);
        else if (result.kind === "avoided") {
          addTaken(tally, 0, weight);
          tally.dealt += weight * counterDealt;
        } else if (result.kind === "loop") addTaken(tally, 0, weight);
        else if (result.to === "defender") addTaken(tally, result.damage, weight);
        else {
          addTaken(tally, 0, weight);
          tally.dealt += weight * result.damage;
        }
      });
    }

    return {
      defense,
      expectedTaken: [...tally.taken].reduce((s, [taken, w]) => s + taken * w, 0),
      worstLikelyTaken: worstLikely(tally.taken),
      expectedDealt: tally.dealt,
      exact,
    };
  };

  return ALL_DEFENSES.map((defense) =>
    outlookFor(defense, defense === "deflect" ? DEFLECT_SUPPORT : MAX_EXACT_SUPPORT),
  );
}
