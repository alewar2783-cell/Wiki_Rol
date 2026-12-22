import { byId } from "./calc";
import { defaultMaterial, putAbility, putGear, putMod, clampCount } from "./recipe";
import { emptyRecipe, type Library, type Recipe } from "./types";
import { plain } from "./words";

// Leer «3 esqueletos gigantes con armadura de oro y regenerar»: qué piezas nombra y qué no existe.

export type Leftover = {
  text: string;
  /** Si venía después de una pieza de equipo («espada de cristal»), cuál: puede ser un material nuevo. */
  gearId: string | null;
};
export type ReadResult = {
  recipe: Recipe;
  count: number;
  /** Cuántas piezas reconoció. */
  found: number;
  leftovers: Leftover[];
};

type EntryKind = "species" | "modifier" | "ability" | "gear" | "material";
type Entry = { kind: EntryKind; id: string; words: string[] };

const FILLER = new Set("con y e un una la el los las de habilidad mas x".split(" "));

/** ¿Iguales, salvo un error de tipeo (una letra de más, de menos o cambiada)? */
export function oneTypo(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  return (
    a.slice(i + 1) === b.slice(i + 1) ||
    a.slice(i + 1) === b.slice(i) ||
    a.slice(i) === b.slice(i + 1)
  );
}

function dictionary(lib: Library): Entry[] {
  const entries: Entry[] = [];
  const add = (kind: EntryKind, id: string, text: string) => {
    const words = plain(text)
      .replace(/[^a-zñ0-9 ]+/g, " ")
      .split(/\s+/)
      .filter(Boolean);
    if (words.length > 0) entries.push({ kind, id, words });
  };
  for (const one of lib.species) add("species", one.id, one.name);
  for (const one of lib.modifier) {
    add("modifier", one.id, one.name);
    if (one.feminine && one.feminine !== one.name) add("modifier", one.id, one.feminine);
  }
  for (const one of lib.ability) add("ability", one.id, one.name);
  for (const one of lib.gear) add("gear", one.id, one.name);
  for (const one of lib.material) {
    for (const text of [one.name, ...one.aliases]) add("material", one.id, text);
  }
  // Primero los nombres más largos: «golpe fuerte» antes que «golpe»
  return entries.sort((a, b) => b.words.length - a.words.length);
}

export function readText(lib: Library, text: string): ReadResult {
  // Las mismas palabras dos veces: para comparar y como se escribieron
  const tokens = text
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map((original) => ({ original, word: plain(original) }));
  const entries = dictionary(lib);
  const matches = (written: string, word: string, loose: boolean) =>
    written === word ||
    written === `${word}s` ||
    written === `${word}es` ||
    (loose && word.length >= 5 && oneTypo(written, word));
  const find = (at: number, kinds: EntryKind[], loose: boolean) =>
    entries.find(
      (entry) =>
        kinds.includes(entry.kind) &&
        entry.words.every((word, j) => {
          const token = tokens[at + j];
          return token !== undefined && matches(token.word, word, loose);
        }),
    );
  const MAIN: EntryKind[] = ["species", "modifier", "ability", "gear"];

  let recipe = emptyRecipe();
  let count = 1;
  let found = 0;
  const leftovers: Leftover[] = [];
  /** Las piezas nombradas, a la espera de su material. */
  const gear: { id: string; material: string | null }[] = [];

  for (let i = 0; i < tokens.length;) {
    const { word, original } = tokens[i]!;
    if (/^\d+$/.test(word)) {
      count = clampCount(Number(word));
      i++;
      continue;
    }
    const last = gear[gear.length - 1];
    const waiting = last && !last.material ? last : null;
    let start = waiting && word === "de" ? i + 1 : i;
    let entry = waiting
      ? (find(start, ["material"], false) ?? find(start, ["material"], true))
      : undefined;
    if (!entry) {
      start = i;
      entry = find(i, [...MAIN, "material"], false) ?? find(i, MAIN, true);
    }
    if (entry && !(entry.kind === "species" && recipe.species)) {
      const { id } = entry;
      found++;
      if (entry.kind === "species") recipe = { ...recipe, species: id };
      else if (entry.kind === "modifier") recipe = putMod(lib, recipe, id);
      else if (entry.kind === "ability") recipe = putAbility(recipe, id);
      else if (entry.kind === "gear") gear.push({ id, material: null });
      else for (const one of gear) one.material ??= id;
      i = start + entry.words.length;
      continue;
    }
    // «de cristal»: si lo que sigue tampoco existe, es un solo pedazo
    const next = tokens[i + 1];
    const unknownOf =
      word === "de" &&
      next !== undefined &&
      !FILLER.has(next.word) &&
      !find(i + 1, [...MAIN, "material"], true);
    if (FILLER.has(word) && !unknownOf) {
      i++;
      continue;
    }
    leftovers.push({
      text: unknownOf ? `${original} ${next.original}` : original,
      gearId: unknownOf && waiting ? waiting.id : null,
    });
    i += unknownOf ? 2 : 1;
  }
  const fallback = defaultMaterial(lib);
  for (const { id, material } of gear) {
    const chosen = material ?? fallback;
    if (chosen && byId(lib.gear, id)) recipe = putGear(recipe, id, chosen);
  }
  return { recipe, count, found, leftovers };
}
