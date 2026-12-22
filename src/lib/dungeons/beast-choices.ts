import { type Beast, calculate } from "@/lib/bestiary/calc";
import { readText } from "@/lib/bestiary/read-text";
import { emptyRecipe, type Library, type Recipe, type Saved } from "@/lib/bestiary/types";
import { plain } from "@/lib/bestiary/words";

const SHOWN = 8;

export type Shelf = { lib: Library; saved: Saved };
type Choice = { key: string; recipe: Recipe; beast: Beast };

/** Lo que coincide con lo escrito: la criatura armada con esas palabras, las guardadas y las especies. */
export function beastChoices({ lib, saved }: Shelf, query: string): Choice[] {
  const wanted = plain(query.trim());
  const has = (name: string) => !wanted || plain(name).includes(wanted);
  const choice = (key: string, recipe: Recipe): Choice[] => {
    const beast = calculate(lib, recipe);
    // Con su nombre escrito: la ficha de la sala lo muestra sin leer el bestiario
    return beast ? [{ key, recipe: { ...recipe, name: beast.name }, beast }] : [];
  };
  const read = wanted ? readText(lib, query) : null;
  const exact = read?.recipe.species && read.leftovers.length === 0 ? read.recipe : null;
  const plainSpecies =
    exact && exact.mods.length + exact.gear.length + exact.abilities.length === 0
      ? exact.species
      : null;
  return [
    ...(exact && !plainSpecies ? choice("written", exact) : []),
    ...saved.combos
      .flatMap((one) => choice(one.id, one.recipe))
      .filter(({ beast }) => has(beast.name)),
    ...lib.species
      .filter((one) => !one.hidden && (has(one.name) || one.id === plainSpecies))
      .flatMap((one) => choice(one.id, emptyRecipe(one.id))),
  ].slice(0, SHOWN);
}
