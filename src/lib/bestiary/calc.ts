import {
  BEAST_STATS,
  type BeastStat,
  type Change,
  type ChangeOp,
  clampStat,
  type Library,
  type Piece,
  type Recipe,
} from "./types";
import { formatNumber, joinWords, lowerFirst, upperFirst } from "./words";

// La cuenta del bestiario: qué números, habilidades y nombre salen de una receta. Pura: no toca pantalla ni base.
// Orden fijo: base, multiplicar, sumar, fijar y, al final, el ajuste a mano. Se redondea una sola vez.

export const byId = <T extends { id: string }>(
  list: readonly T[],
  id: string | null | undefined,
) => (id ? list.find((item) => item.id === id) : undefined);

/** Lo que suma un equipo: lo bueno se multiplica por el material, lo malo queda igual. */
export function gearChanges(
  gear: Pick<Piece<"gear">, "changes">,
  material: Pick<Piece<"material">, "factor" | "changes">,
): Change[] {
  const sum = new Map<BeastStat, number>();
  const add = (stat: BeastStat, value: number) => sum.set(stat, (sum.get(stat) ?? 0) + value);
  for (const { stat, value } of gear.changes)
    add(stat, value > 0 ? value * material.factor : value);
  for (const { stat, value } of material.changes) add(stat, value);
  return BEAST_STATS.flatMap((stat) => {
    const value = Math.round(Number((sum.get(stat) ?? 0).toFixed(6)));
    return value === 0 ? [] : [{ stat, op: "add" as const, value }];
  });
}
export const gearName = (gear: { name: string }, material: { name: string }) =>
  `${gear.name} de ${lowerFirst(material.name)}`;

/** Los modificadores puestos que existen, en el orden de los grupos (no en el de los clics). */
export function modsOf(lib: Library, recipe: Recipe): Piece<"modifier">[] {
  const place = (mod: Piece<"modifier">) => {
    const index = lib.group.findIndex((group) => group.id === mod.groupId);
    return index < 0 ? lib.group.length : index;
  };
  return lib.modifier
    .filter((mod) => recipe.mods.includes(mod.id))
    .map((mod, index) => ({ mod, index }))
    .sort((a, b) => place(a.mod) - place(b.mod) || a.index - b.index)
    .map(({ mod }) => mod);
}
/** El equipo puesto que existe. */
export function gearOf(
  lib: Library,
  recipe: Recipe,
): { gear: Piece<"gear">; material: Piece<"material"> }[] {
  return recipe.gear.flatMap(([gearId, materialId]) => {
    const gear = byId(lib.gear, gearId);
    const material = byId(lib.material, materialId);
    return gear && material ? [{ gear, material }] : [];
  });
}

/** «Jefa araña gigante venenosa de hielo con armadura de oro y espada de hierro»; vacío si falta la especie. */
export function autoName(lib: Library, recipe: Recipe): string {
  const species = byId(lib.species, recipe.species);
  if (!species) return "";
  const read = (mod: Piece<"modifier">) =>
    lowerFirst(species.gender === "f" ? mod.feminine || mod.name : mod.name);
  const mods = modsOf(lib, recipe);
  const isOf = (mod: Piece<"modifier">) => /^(de|del|con|sin)\s/i.test(mod.name);
  // El rango va al final de los adjetivos: «esqueleto gigante furioso veterano»
  const rank = lib.group.find((group) => group.baseKey === "rango")?.id;
  const after = mods.filter((mod) => !mod.before);
  const adjectives = after.filter((mod) => !isOf(mod));
  const words = [
    ...mods.filter((mod) => mod.before).map(read),
    species.name,
    ...adjectives.filter((mod) => !rank || mod.groupId !== rank).map(read),
    ...adjectives.filter((mod) => rank && mod.groupId === rank).map(read),
    ...after.filter(isOf).map(read),
  ];
  if (mods.some((mod) => mod.before)) {
    const at = words.indexOf(species.name);
    words[at] = lowerFirst(species.name);
  }
  const gear = joinWords(
    gearOf(lib, recipe).map((one) => lowerFirst(gearName(one.gear, one.material))),
  );
  return upperFirst(words.join(" ") + (gear ? ` con ${gear}` : ""));
}

export type Step = {
  op: ChangeOp;
  value: number;
  /** De dónde sale: «Gigante», «Armadura de oro». */
  from: string;
  kind: "modifier" | "gear";
  id: string;
};
export type StatResult = {
  base: number;
  steps: Step[];
  /** Lo que da la cuenta. */
  computed: number;
  /** Lo que vale: la cuenta o el ajuste a mano. */
  value: number;
  adjusted: boolean;
  rounded: boolean;
};
export type BeastAbility = Piece<"ability"> & { source: "own" | "added" | "modifier" };
export type Beast = {
  species: Piece<"species">;
  name: string;
  stats: Record<BeastStat, StatResult>;
  abilities: BeastAbility[];
  rules: { from: string; text: string }[];
  fights: string;
  loot: string;
};

const WEIGHT: Record<ChangeOp, number> = { mul: 0, add: 1, set: 2 };

function statResult(base: number, stat: BeastStat, steps: Step[], adjust?: number): StatResult {
  const ordered = steps
    .map((step, index) => ({ step, index }))
    .sort((a, b) => WEIGHT[a.step.op] - WEIGHT[b.step.op] || a.index - b.index)
    .map(({ step }) => step);
  let raw = base;
  for (const { op, value } of ordered) {
    raw = op === "mul" ? raw * value : op === "add" ? raw + value : value;
  }
  const computed = clampStat(stat, raw);
  return {
    base,
    // Multiplicar un cero no explica nada
    steps: ordered.filter((step) => !(step.op === "mul" && base === 0)),
    computed,
    value: adjust ?? computed,
    adjusted: adjust !== undefined,
    rounded: Math.abs(raw - computed) > 1e-6,
  };
}

/** La criatura de una receta; null si le falta la especie. Las piezas que ya no existen se saltean. */
export function calculate(lib: Library, recipe: Recipe): Beast | null {
  const species = byId(lib.species, recipe.species);
  if (!species) return null;
  const mods = modsOf(lib, recipe);
  const gear = gearOf(lib, recipe);
  const steps: (Step & { stat: BeastStat })[] = [
    ...mods.flatMap((mod) =>
      mod.changes.map((change) => ({
        ...change,
        from: mod.name,
        kind: "modifier" as const,
        id: mod.id,
      })),
    ),
    ...gear.flatMap((one) =>
      gearChanges(one.gear, one.material).map((change) => ({
        ...change,
        from: gearName(one.gear, one.material),
        kind: "gear" as const,
        id: one.gear.id,
      })),
    ),
  ];
  const stats = Object.fromEntries(
    BEAST_STATS.map((stat) => [
      stat,
      statResult(
        species.stats[stat],
        stat,
        steps
          .filter((step) => step.stat === stat)
          .map(({ op, value, from, kind, id }) => ({ op, value, from, kind, id })),
        recipe.adjust[stat],
      ),
    ]),
  ) as Record<BeastStat, StatResult>;

  const abilities: BeastAbility[] = [];
  const addAbility = (id: string | null, source: BeastAbility["source"]) => {
    const ability = byId(lib.ability, id);
    if (ability && !abilities.some((one) => one.id === ability.id)) {
      abilities.push({ ...ability, source });
    }
  };
  species.abilities.forEach((id) => addAbility(id, "own"));
  mods.forEach((mod) => addAbility(mod.abilityId, "modifier"));
  recipe.abilities.forEach((id) => addAbility(id, "added"));

  return {
    species,
    name: recipe.name || autoName(lib, recipe),
    stats,
    abilities,
    rules: [...mods, ...gear.map((one) => one.material)]
      .filter((piece) => piece.rule)
      .map((piece) => ({ from: piece.name, text: piece.rule })),
    fights: recipe.fights || species.fights,
    loot: recipe.loot || species.loot,
  };
}

/** «30 × 2 (Gigante) + 24 (Armadura de oro)». */
export function breakdown({ base, steps }: Pick<StatResult, "base" | "steps">): string {
  return steps.reduce((text, { op, value, from }) => {
    const sign =
      op === "mul"
        ? ` × ${formatNumber(value)}`
        : op === "set"
          ? ` → ${formatNumber(value)}`
          : `${value < 0 ? " − " : " + "}${formatNumber(Math.abs(value))}`;
    return `${text}${sign} (${from})`;
  }, formatNumber(base));
}

/** El ataque más fuerte de la criatura (caras del dado). */
export const bestAttack = (beast: Beast) =>
  Math.max(beast.stats.dmg.value, beast.stats.dmgD.value, beast.stats.dmgM.value);
