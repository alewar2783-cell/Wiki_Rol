import { esBestiary } from "@/i18n/bestiary";
import { autoName, byId, gearName, gearOf, modsOf } from "./calc";
import { type ReadResult, readText } from "./read-text";
import type { Library, Piece, PieceKind, Recipe } from "./types";
import { lowerFirst, plain, upperFirst } from "./words";

// Las sugerencias del buscador: armar lo escrito, sumarlo a lo que hay, elegir una pieza o crear lo que no existe.

export type SearchOption = { label: string; note: string } & (
  | { do: "build"; read: ReadResult }
  | { do: "add"; read: ReadResult }
  | { do: "pick"; kind: "species" | "modifier" | "ability" | "gear"; id: string }
  | {
      do: "create";
      kind: PieceKind;
      name: string;
      groupId?: string | undefined;
      gearId?: string | undefined;
      read: ReadResult;
    }
  /** Solo avisa qué falta. */
  | { do: "none" }
);

const MAX_OPTIONS = 7;
const t = esBestiary.search;

const namesOf = (lib: Library, recipe: Recipe) => [
  ...modsOf(lib, recipe).map((one) => one.name),
  ...gearOf(lib, recipe).map((one) => gearName(one.gear, one.material)),
];
const abilitiesOf = (lib: Library, recipe: Recipe) =>
  recipe.abilities.flatMap((id) => byId(lib.ability, id)?.name ?? []);

export function searchOptions(
  lib: Library,
  current: Recipe,
  text: string,
  /** En la galería las tarjetas ya muestran las especies que coinciden: no se repiten en la lista. */
  gallery: { matches: number } | null,
): SearchOption[] {
  const typed = text.trim();
  if (!typed) return [];
  const read = readText(lib, typed);
  const { recipe, count, found, leftovers } = read;
  const justOne = recipe.species !== null && found === 1 && leftovers.length === 0;
  if (gallery && justOne && count === 1) return [];
  if (gallery && found === 0 && gallery.matches > 0) return [];

  const options: SearchOption[] = [];
  const target = autoName(lib, current);
  if (recipe.species) {
    const label = [autoName(lib, recipe), ...abilitiesOf(lib, recipe)].join(", ");
    options.push({
      do: "build",
      read,
      label: count > 1 ? `${count} × ${label}` : label,
      note: leftovers.length ? t.buildWithout(leftovers.map((one) => one.text)) : t.build,
    });
  } else if (found > 0) {
    const label = [...namesOf(lib, recipe), ...abilitiesOf(lib, recipe)].join(", ");
    options.push(
      target
        ? { do: "add", read, label: t.add(label), note: t.addTo(target) }
        : { do: "none", label, note: t.needsSpecies },
    );
  }

  const query = plain(typed);
  const suggest = (kind: "species" | "modifier" | "ability" | "gear") => {
    const pieces: Piece[] = lib[kind];
    for (const one of pieces
      .filter(
        (piece) =>
          !piece.hidden &&
          plain(piece.name)
            .split(" ")
            .some((_, i, words) => words.slice(i).join(" ").startsWith(query)),
      )
      .slice(0, 3)) {
      options.push({
        do: "pick",
        kind,
        id: one.id,
        label: one.name,
        note: esBestiary.kinds[kind],
      });
    }
  };
  if (!gallery && !justOne && (!recipe.species || leftovers.length)) suggest("species");
  if (target && found === 0) {
    suggest("modifier");
    suggest("ability");
    suggest("gear");
  }

  // Lo que no existe se puede crear acá mismo
  const missing =
    found === 0 && leftovers.length > 1
      ? [{ text: typed, gearId: null }]
      : leftovers.length < 3
        ? leftovers
        : leftovers.slice(0, 1);
  for (const { text: words, gearId } of missing) {
    const name = upperFirst(words.trim());
    const isOf = /^de /i.test(name);
    const gear = byId(lib.gear, gearId);
    if (gear) {
      const material = upperFirst(name.replace(/^de /i, ""));
      options.push({
        do: "create",
        kind: "material",
        name: material,
        gearId: gear.id,
        read,
        label: t.createMaterial(material),
        note: t.putOn(lowerFirst(gear.name)),
      });
    }
    options.push({
      do: "create",
      kind: "modifier",
      name,
      groupId: isOf ? lib.group.find((group) => group.baseKey === "origen")?.id : undefined,
      read,
      label: t.createModifier(name),
      note: recipe.species || target ? t.leaveOn : "",
    });
    if (isOf) continue;
    if (!recipe.species) {
      options.push({
        do: "create",
        kind: "species",
        name,
        read,
        label: t.createSpecies(name),
        note: "",
      });
    }
    options.push({
      do: "create",
      kind: "ability",
      name,
      read,
      label: t.createAbility(name),
      note: "",
    });
  }
  return options.slice(0, MAX_OPTIONS);
}
