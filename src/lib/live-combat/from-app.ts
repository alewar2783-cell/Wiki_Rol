import type { AbilityCombat, CombatStatMod, EffectRoll } from "@/engines/combat/ability";
import { rollStat } from "@/engines/combat/dice";
import type { Combatant, StatKey } from "@/engines/combat/types";
import { type Node, parseFormula, variablesOf } from "@/engines/formula/parse";
import { esLiveCombat } from "@/i18n/live-combat";
import { type Beast, byId, calculate } from "@/lib/bestiary/calc";
import { toCombatant } from "@/lib/bestiary/combatant";
import type { Library, Recipe } from "@/lib/bestiary/types";
import { parseAbilityCombat } from "@/lib/combat/ability-schema";
import type { CombatStatMap } from "@/lib/combat/stat-map";
import type { SheetAbility } from "@/lib/sheets/abilities";
import type { SheetField } from "@/lib/sheets/variables";
import type { FighterInput } from "./fight";
import type { LiveAbility } from "./types";

// De una ficha o de una criatura del bestiario a alguien que pelea. Puro: no lee ni escribe en la base.

export const STATS: StatKey[] = ["v", "precision", "f", "dmg", "dmgD", "dmgM"];
const whole = (value: number) => Math.max(0, Math.min(99999, Math.round(value)));

const numberText = (value: number) => String(Math.round(value * 1e6) / 1e6);
const LEVEL: Record<string, number> = { "+": 1, "-": 1, "*": 2, "/": 2, "^": 3 };

/** Escribe una fórmula ya leída, con las variables puestas. */
function write(node: Node, vars: Record<string, number>): string {
  const valueOf = (value: number) => (value < 0 ? `(${numberText(value)})` : numberText(value));
  switch (node.type) {
    case "number":
      return valueOf(node.value);
    case "variable":
      return valueOf(vars[node.name] ?? 0);
    case "dice": {
      const keep = node.keep && `k${node.keep.mode === "highest" ? "h" : "l"}${node.keep.count}`;
      return `${node.count}d${node.sides}${keep ?? ""}`;
    }
    case "negate":
      return `(-${write(node.arg, vars)})`;
    case "call":
      return `${node.name}(${node.args.map((arg) => write(arg, vars)).join(", ")})`;
    case "binary": {
      const level = LEVEL[node.op] ?? 0;
      const side = (child: Node, right: boolean) => {
        const text = write(child, vars);
        if (child.type !== "binary") return text;
        const inner = LEVEL[child.op] ?? 0;
        // A la derecha, y en las potencias, lo del mismo nivel también va entre paréntesis
        const loose = inner < level || (inner === level && (right || node.op === "^"));
        return loose || level === 0 ? `(${text})` : text;
      };
      const right = side(node.right, true);
      const minus = /^\(-([\d.]+)\)$/.exec(right);
      if (node.op === "+" && minus) return `${side(node.left, false)} - ${minus[1]}`;
      return `${side(node.left, false)} ${node.op} ${right}`;
    }
  }
}

/** La notación con sus variables ya puestas (`1d20 + @mod` → `1d20 + 3`). Si le falta alguna, vacía: no tira. */
export function resolveNotation(notation: string, vars: Record<string, number>): string {
  const parsed = parseFormula(notation, { dice: true });
  if (!parsed.ok || variablesOf(parsed.value).some((name) => vars[name] === undefined)) return "";
  return write(parsed.value, vars);
}

const describeRolls = (rolls: readonly EffectRoll[]): string =>
  rolls
    .map(
      (roll) =>
        `${roll.options.map((option) => option.label).join(" / ")} (${esLiveCombat.percent(roll.chance)})`,
    )
    .join(", ")
    .slice(0, 600);

/** La habilidad para el motor, con las variables ya puestas (lo que falte vale 0). */
function resolveCombat(
  combat: AbilityCombat | null,
  vars: Record<string, number>,
): AbilityCombat | null {
  if (!combat) return null;
  const put = (formula: string) => resolveNotation(formula, vars) || "0";
  const mods = (list: CombatStatMod[]) => list.map((one) => ({ ...one, value: put(one.value) }));
  const rolls = (list: EffectRoll[]): EffectRoll[] =>
    list.map((roll) => ({
      ...roll,
      options: roll.options.map((option) => ({
        ...option,
        modifiers: mods(option.modifiers),
        damagePerTurn: option.damagePerTurn === null ? null : put(option.damagePerTurn),
        then: rolls(option.then),
      })),
    }));
  return parseAbilityCombat(
    combat.type === "attack"
      ? { ...combat, damageMult: put(combat.damageMult), onHit: rolls(combat.onHit) }
      : { ...combat, modifiers: mods(combat.modifiers) },
  );
}

function attackPart(combat: AbilityCombat | null, vars: Record<string, number>) {
  if (combat?.type !== "attack") return { attack: null, onHit: "" };
  // `damageMult` no lleva dados: la «tirada» es solo la cuenta
  const mult = Math.max(0, rollStat(combat.damageMult, vars, Math.random).total);
  return {
    attack: { kind: combat.attack, mult, crit: combat.critBonus },
    onHit: describeRolls(combat.onHit),
  };
}

export function fromCombatant(c: Omit<Combatant, "id" | "side">): FighterInput {
  const hpMax = whole(Math.max(c.hpMax, c.hp, 1));
  return {
    name: c.name.slice(0, 100),
    stats: Object.fromEntries(
      STATS.map((key) => [key, resolveNotation(c.stats[key], c.vars)]),
    ) as Record<StatKey, string>,
    // Una ficha sin vida cargada entra con 1, para que se vea y el GM la corrija
    hp: c.hpMax <= 0 && c.hp <= 0 ? hpMax : whole(c.hp),
    hpMax,
    mana: whole(c.mana),
    manaMax: whole(Math.max(c.manaMax, c.mana)),
    abilities: [],
  };
}

/** Una ficha ya resuelta. `pj`: su participación, si la maneja un jugador. */
export function fromSheet(input: {
  combatant: Omit<Combatant, "id" | "side">;
  fields: readonly SheetField[];
  abilities: readonly SheetAbility[];
  map: CombatStatMap;
  locked: readonly string[];
  pj: string | null;
}): FighterInput {
  const { combatant, fields, abilities, map, locked, pj } = input;
  const field = (key: string) => fields.find((one) => one.key === key);
  // Oculto para su jugador: el campo, o alguna variable que usa su fórmula o su dado
  const isSecret = (key: string) => {
    const one = field(key);
    if (!one) return false;
    if (one.isHidden || locked.includes(key)) return true;
    const formula = one.kind === "dice" ? one.value.notation : one.formula;
    if (typeof formula !== "string" || !formula) return false;
    const parsed = parseFormula(formula, { dice: true });
    return (
      parsed.ok &&
      variablesOf(parsed.value).some(
        (name) => locked.includes(name) || field(name.replace(/_max$/, ""))?.isHidden,
      )
    );
  };
  return {
    ...fromCombatant(combatant),
    pj,
    side: pj ? "party" : "enemy",
    secretStats: STATS.filter((key) => isSecret(map[key])),
    secretHp: isSecret(map.hp),
    sheetHp: pj !== null && combatant.hpMax > 0,
    secretMana: isSecret(map.mana),
    abilities: abilities
      .filter((one) => one.nature !== "passive" || one.costs.length > 0)
      .slice(0, 80)
      .map((one): LiveAbility => ({
        combat: resolveCombat(parseAbilityCombat(one.combat), combatant.vars),
        uses: one.usesCurrent,
        id: one.id,
        name: one.name,
        text: one.description.slice(0, 1000),
        cost: whole(
          one.costs.reduce(
            (sum, cost) =>
              cost.kind === "resource" && cost.key === map.mana ? sum + cost.amount : sum,
            0,
          ),
        ),
        ...attackPart(parseAbilityCombat(one.combat), combatant.vars),
        secret: one.isHidden,
      })),
  };
}

export function fromBeast(lib: Library, beast: Beast): FighterInput {
  const type = byId(lib.type, beast.species.typeId);
  return {
    ...fromCombatant(toCombatant(beast)),
    icon: beast.species.icon ?? type?.icon ?? null,
    tone: type?.tone ?? 8,
    abilities: beast.abilities.map(({ id, name, text, combat, manaCost, uses }) => ({
      combat: resolveCombat(combat, {}),
      uses,
      id,
      name,
      text,
      cost: whole(manaCost),
      ...attackPart(combat, {}),
      secret: false,
    })),
  };
}

export function fromRecipe(lib: Library, recipe: Recipe): FighterInput | null {
  const beast = calculate(lib, recipe);
  return beast && fromBeast(lib, beast);
}

/** Uno sumado a mano: nombre y vida, con números del montón. */
export const fromScratch = (name: string, hp: number): FighterInput => ({
  name,
  stats: { v: "1d10", precision: "1d10", f: "1d4", dmg: "1d6", dmgD: "", dmgM: "" },
  hp,
  hpMax: hp,
  mana: 0,
  manaMax: 0,
  icon: "person",
  abilities: [],
});
