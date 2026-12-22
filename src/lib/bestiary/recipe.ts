import { autoName, byId } from "./calc";
import { type Difficulty, difficultyOf } from "./difficulty";
import {
  emptyRecipe,
  type GroupItem,
  type Library,
  MAX_COUNT,
  type Party,
  type PieceKind,
  type Recipe,
  type Saved,
} from "./types";

// Cambios sobre una receta (siempre devuelven otra) y quién usa cada pieza.

/** Pone un modificador; en un grupo donde se elige uno solo, saca al que estaba. */
export function putMod(lib: Library, recipe: Recipe, id: string): Recipe {
  const mod = byId(lib.modifier, id);
  if (!mod || recipe.mods.includes(id)) return recipe;
  const single = byId(lib.group, mod.groupId)?.single ?? false;
  const kept = single
    ? recipe.mods.filter((other) => byId(lib.modifier, other)?.groupId !== mod.groupId)
    : recipe.mods;
  return { ...recipe, mods: [...kept, id] };
}
export const toggleMod = (lib: Library, recipe: Recipe, id: string): Recipe =>
  recipe.mods.includes(id)
    ? { ...recipe, mods: recipe.mods.filter((other) => other !== id) }
    : putMod(lib, recipe, id);

/** De cada pieza se lleva una sola: la armadura de oro reemplaza a la de hierro. */
export function putGear(recipe: Recipe, gearId: string, materialId: string): Recipe {
  const has = recipe.gear.some(([id]) => id === gearId);
  return {
    ...recipe,
    gear: has
      ? recipe.gear.map((one): [string, string] => (one[0] === gearId ? [gearId, materialId] : one))
      : [...recipe.gear, [gearId, materialId]],
  };
}
export const hasGear = (recipe: Recipe, gearId: string, materialId: string) =>
  recipe.gear.some(([gear, material]) => gear === gearId && material === materialId);
export const toggleGear = (recipe: Recipe, gearId: string, materialId: string): Recipe =>
  hasGear(recipe, gearId, materialId)
    ? { ...recipe, gear: recipe.gear.filter(([id]) => id !== gearId) }
    : putGear(recipe, gearId, materialId);

export const putAbility = (recipe: Recipe, id: string): Recipe =>
  recipe.abilities.includes(id) ? recipe : { ...recipe, abilities: [...recipe.abilities, id] };
export const toggleAbility = (recipe: Recipe, id: string): Recipe =>
  recipe.abilities.includes(id)
    ? { ...recipe, abilities: recipe.abilities.filter((other) => other !== id) }
    : putAbility(recipe, id);

/** Cambiar de criatura conserva modificadores y equipo; lo escrito a mano era de la anterior. */
export const putSpecies = (recipe: Recipe, id: string): Recipe =>
  recipe.species === id
    ? recipe
    : { ...recipe, species: id, adjust: {}, name: "", fights: "", loot: "" };

/** El material de un equipo cuando no se dijo cuál: hierro, o el primero. */
export const defaultMaterial = (lib: Library): string | null =>
  (lib.material.find((one) => one.baseKey === "hierro") ?? lib.material[0])?.id ?? null;

export const clampCount = (count: number) => Math.min(MAX_COUNT, Math.max(1, Math.round(count)));

/** Suma al grupo; si ya está la misma receta, sube la cantidad. */
export function addToGroup(items: readonly GroupItem[], item: GroupItem): GroupItem[] {
  const key = JSON.stringify(item.recipe);
  return items.some((one) => JSON.stringify(one.recipe) === key)
    ? items.map((one) =>
        JSON.stringify(one.recipe) === key
          ? { ...one, count: clampCount(one.count + item.count) }
          : one,
      )
    : [...items, item];
}

/** ¿Tiene algo puesto encima de la criatura? */
export const isTouched = (recipe: Recipe) =>
  recipe.mods.length + recipe.gear.length + recipe.abilities.length > 0 ||
  Object.keys(recipe.adjust).length > 0;

export type Use = { where: "combo" | "group" | "species" | "modifier"; name: string };

/** Dónde se usa una pieza, para avisar antes de borrarla. `unnamed` = una combinación sin especie. */
export function usesOf(
  lib: Library,
  saved: Saved,
  kind: PieceKind,
  id: string,
  unnamed: string,
): Use[] {
  const inRecipe = (recipe: Recipe) => {
    switch (kind) {
      case "species":
        return recipe.species === id;
      case "modifier":
        return recipe.mods.includes(id);
      case "ability":
        return recipe.abilities.includes(id);
      case "gear":
        return recipe.gear.some(([gear]) => gear === id);
      case "material":
        return recipe.gear.some(([, material]) => material === id);
      default:
        return false;
    }
  };
  const uses: Use[] = [
    ...saved.combos
      .filter((combo) => inRecipe(combo.recipe))
      .map(({ recipe }) => ({
        where: "combo" as const,
        name: recipe.name || autoName(lib, recipe) || unnamed,
      })),
    ...saved.groups
      .filter((group) => group.items.some((item) => inRecipe(item.recipe)))
      .map((group) => ({ where: "group" as const, name: group.name })),
  ];
  for (const one of lib.species) {
    if (one.abilities.includes(id) || one.typeId === id) {
      uses.push({ where: "species", name: one.name });
    }
  }
  for (const one of lib.modifier) {
    if (one.abilityId === id || one.groupId === id)
      uses.push({ where: "modifier", name: one.name });
  }
  return uses;
}

/** «Sorprendeme»: una combinación al azar del tipo y la dificultad pedidos; null si no sale ninguna. */
export function randomRecipe(
  lib: Library,
  party: Party,
  wanted: { typeId?: string | null; difficulty?: Difficulty | null },
  random: () => number,
): Recipe | null {
  const pick = <T>(list: T[]) => list[Math.floor(random() * list.length)];
  const shown = <T extends { hidden: boolean }>(list: T[]) => list.filter((one) => !one.hidden);
  const species = shown(lib.species).filter(
    (one) => !wanted.typeId || one.typeId === wanted.typeId,
  );
  if (species.length === 0) return null;
  for (let attempt = 0; attempt < 600; attempt++) {
    let recipe = emptyRecipe(pick(species)!.id);
    const mod = pick(shown(lib.modifier));
    if (mod) recipe = putMod(lib, recipe, mod.id);
    const second = random() < 0.4 ? pick(shown(lib.modifier)) : undefined;
    if (second) recipe = putMod(lib, recipe, second.id);
    const gear = random() < 0.5 ? pick(shown(lib.gear)) : undefined;
    const material = gear && pick(shown(lib.material));
    if (gear && material) recipe = putGear(recipe, gear.id, material.id);
    if (
      !wanted.difficulty ||
      difficultyOf(lib, [{ recipe, count: 1 }], party) === wanted.difficulty
    ) {
      return recipe;
    }
  }
  return null;
}
