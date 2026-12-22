import { byId } from "./calc";
import { type Difficulty, levelOf, lossOf } from "./difficulty";
import { readText } from "./read-text";
import { emptyRecipe, type Library, type Party, type Piece } from "./types";
import { plain } from "./words";

// La portada: qué especies se ven según los filtros y en qué orden.

export type GalleryFilters = {
  /** null: todos; "none": sin tipo. */
  typeId: string | null;
  starred: boolean;
  difficulty: Difficulty | null;
  origin: "mine" | "base" | null;
  sort: "name" | "difficulty" | "recent";
  text: string;
};
export const NO_FILTERS: GalleryFilters = {
  typeId: null,
  starred: false,
  difficulty: null,
  origin: null,
  sort: "name",
  text: "",
};
export const hasFilters = (f: GalleryFilters) =>
  Boolean(f.typeId || f.starred || f.difficulty || f.origin || f.text.trim());

/** La dificultad de una criatura sola contra UN personaje: contra el grupo entero casi todas darían «Fácil». */
const aloneLoss = (lib: Library, id: string, party: Party) =>
  lossOf(lib, [{ recipe: emptyRecipe(id), count: 1 }], { ...party, count: 1 });
export const aloneDifficulty = (lib: Library, id: string, party: Party) =>
  levelOf(aloneLoss(lib, id, party));

export type GalleryResult = {
  species: Piece<"species">[];
  /** Cuántas hay de cada dificultad con los demás filtros puestos. */
  counts: Record<Difficulty, number>;
};

export function galleryOf(
  lib: Library,
  filters: GalleryFilters,
  party: Party,
  /** Cuándo se armó por última vez con cada especie. */
  usedAt: Readonly<Record<string, number>>,
): GalleryResult {
  const text = plain(filters.text);
  const named = text ? readText(lib, text).recipe.species : null;
  const matches = (one: Piece<"species">) => {
    if (!text || one.id === named || plain(one.name).includes(text)) return true;
    const type = byId(lib.type, one.typeId);
    return text.length > 2 && type !== undefined && plain(type.name).startsWith(text);
  };
  const rated = lib.species
    .filter(
      (one) =>
        !one.hidden &&
        (!filters.typeId ||
          (filters.typeId === "none"
            ? !byId(lib.type, one.typeId)
            : one.typeId === filters.typeId)) &&
        (!filters.starred || one.starred) &&
        (!filters.origin || (filters.origin === "mine") === (one.baseKey === null)) &&
        matches(one),
    )
    .map((one) => {
      const loss = aloneLoss(lib, one.id, party);
      return { one, loss, difficulty: levelOf(loss) };
    });

  const counts: Record<Difficulty, number> = { easy: 0, even: 0, hard: 0, deadly: 0 };
  for (const { difficulty } of rated) counts[difficulty]++;

  type Rated = (typeof rated)[number];
  const byName = (a: Rated, b: Rated) => a.one.name.localeCompare(b.one.name, "es");
  const orders: Record<GalleryFilters["sort"], (a: Rated, b: Rated) => number> = {
    name: byName,
    difficulty: (a, b) => a.loss - b.loss || byName(a, b),
    recent: (a, b) => (usedAt[b.one.id] ?? 0) - (usedAt[a.one.id] ?? 0) || byName(a, b),
  };
  return {
    species: rated
      .filter(({ difficulty }) => !filters.difficulty || difficulty === filters.difficulty)
      .sort(orders[filters.sort])
      .map(({ one }) => one),
    counts,
  };
}
