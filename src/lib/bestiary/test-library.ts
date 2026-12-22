import { factoryRows } from "./factory";
import { pieceFromRow, toLibrary } from "./schema";
import { emptyRecipe, type Library, type Piece, type PieceKind, type Recipe } from "./types";

// Para las pruebas: la base de fábrica como biblioteca, con ids fijos, y recetas escritas con las claves.

let next = 0;
export const testId = () => `00000000-0000-4000-8000-${String(++next).padStart(12, "0")}`;

export const factoryLibrary = (): Library =>
  toLibrary(
    factoryRows([], testId).map((row) => {
      const piece = pieceFromRow({ ...row, starred: false, hidden: false });
      if (!piece) throw new Error(`No se lee ${row.base_key}`);
      return piece;
    }),
  );

export function keyed<K extends PieceKind>(lib: Library, kind: K, key: string): Piece<K> {
  const piece = (lib[kind] as Piece<K>[]).find((one) => one.baseKey === key);
  if (!piece) throw new Error(`No está ${kind} ${key}`);
  return piece;
}

export function recipeOf(
  lib: Library,
  species: string | null,
  mods: string[] = [],
  gear: [string, string][] = [],
  abilities: string[] = [],
): Recipe {
  return {
    ...emptyRecipe(species && keyed(lib, "species", species).id),
    mods: mods.map((key) => keyed(lib, "modifier", key).id),
    gear: gear.map(([piece, material]): [string, string] => [
      keyed(lib, "gear", piece).id,
      keyed(lib, "material", material).id,
    ]),
    abilities: abilities.map((key) => keyed(lib, "ability", key).id),
  };
}
