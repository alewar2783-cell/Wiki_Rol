import type { AbilityCombat } from "@/engines/combat/ability";
import type { StatKey } from "@/engines/combat/types";

// Bestiario por piezas: los datos. Una criatura nunca se guarda: se guarda la RECETA (qué piezas usa) y se calcula.

/** Vida y maná son números; los otros seis, las caras de un dado (10 es `1d10`; 0, no tiene ese ataque). */
export const BEAST_STATS = ["hp", "mana", "v", "precision", "f", "dmg", "dmgD", "dmgM"] as const;
export type BeastStat = (typeof BEAST_STATS)[number];
export type BeastStats = Record<BeastStat, number>;

export const isDieStat = (stat: BeastStat): stat is StatKey => stat !== "hp" && stat !== "mana";

export const PIECE_KINDS = [
  "species",
  "modifier",
  "gear",
  "material",
  "ability",
  "type",
  "group",
] as const;
export type PieceKind = (typeof PIECE_KINDS)[number];

export type ChangeOp = "mul" | "add" | "set";
/** Un renglón de «qué cambia». Orden fijo de la cuenta: multiplicar, sumar, fijar. */
export type Change = { stat: BeastStat; op: ChangeOp; value: number };

export type Gender = "m" | "f";

/** `icon`: un nombre de Phosphor (ver components/bestiary/piece-icon); null, el de su clase. */
type WithIcon = { icon: string | null };
export type SpeciesData = WithIcon & {
  gender: Gender;
  typeId: string | null;
  stats: BeastStats;
  abilities: string[];
  description: string;
  weakness: string;
  fights: string;
  loot: string;
  /** Una imagen del mundo (nace oculta para los jugadores). */
  image: string | null;
};
export type ModifierData = WithIcon & {
  /** Cómo se lee en femenino («Acorazada»). */
  feminine: string;
  groupId: string | null;
  changes: Change[];
  /** La habilidad que suma. */
  abilityId: string | null;
  rule: string;
  description: string;
  /** Va delante del nombre: «Jefe esqueleto». */
  before: boolean;
};
export type GearData = WithIcon & {
  changes: Change[];
  /** Los materiales que se ofrecen a la vista en el armador; el resto, en «Todo el equipo». */
  common: string[];
};
export type MaterialData = WithIcon & {
  /** Multiplica lo bueno de la pieza; lo malo (el peso) queda igual. */
  factor: number;
  changes: Change[];
  rule: string;
  /** Otras formas de escribirlo: «dorado». */
  aliases: string[];
};
export type AbilityData = WithIcon & {
  text: string;
  /** Lo que entiende el Simulador (el mismo formato que las habilidades de ficha); null si solo es texto. */
  combat: AbilityCombat | null;
  manaCost: number;
  uses: number | null;
};
/** `tone`: el color de sus tarjetas, de 1 a 8. */
export type TypeData = WithIcon & { tone: number };
/** `single`: se elige uno solo del grupo. */
export type GroupData = { single: boolean };

export type PieceDataMap = {
  species: SpeciesData;
  modifier: ModifierData;
  gear: GearData;
  material: MaterialData;
  ability: AbilityData;
  type: TypeData;
  group: GroupData;
};

type PieceBase = {
  id: string;
  name: string;
  hidden: boolean;
  starred: boolean;
  /** Cuál es de la base de fábrica; null si es propia. */
  baseKey: string | null;
  position: string;
};
export type Piece<K extends PieceKind = PieceKind> = {
  [P in K]: PieceBase & { kind: P } & PieceDataMap[P];
}[K];

export type Library = { [K in PieceKind]: Piece<K>[] };

export type Recipe = {
  species: string | null;
  mods: string[];
  /** [pieza, material]; de cada pieza se lleva una sola. */
  gear: [string, string][];
  /** Habilidades agregadas a mano (las propias salen de la especie y los modificadores). */
  abilities: string[];
  /** «Solo esta vez»: el número final, puesto a mano. */
  adjust: Partial<BeastStats>;
  /** Vacío: el nombre se arma solo. */
  name: string;
  fights: string;
  loot: string;
};
export type GroupItem = { recipe: Recipe; count: number };
export type SavedCombo = { id: string; position: string; recipe: Recipe };
export type BeastGroup = { name: string; items: GroupItem[]; fights: string; loot: string };
export type SavedGroup = BeastGroup & { id: string; position: string };
export type Saved = { combos: SavedCombo[]; groups: SavedGroup[] };

/** Con quién se compara la dificultad. */
export type Party = { count: number; hp: number; dmg: number };
export const DEFAULT_PARTY: Party = { count: 4, hp: 50, dmg: 10 };

export const MAX_COUNT = 20;
export const MAX_FACES = 1000;
export const MAX_POINTS = 9999;
export const MAX_NAME = 60;
/** El nombre de una combinación (el automático puede ser largo). */
export const MAX_RECIPE_NAME = 120;

export const emptyRecipe = (species: string | null = null): Recipe => ({
  species,
  mods: [],
  gear: [],
  abilities: [],
  adjust: {},
  name: "",
  fights: "",
  loot: "",
});
export const emptyGroup = (): BeastGroup => ({ name: "", items: [], fights: "", loot: "" });

/** El valor de un número de la criatura dentro de lo permitido: entero, la vida desde 1 y el resto desde 0. */
export function clampStat(stat: BeastStat, value: number): number {
  // (toFixed: 35 × 0,7 da 24,499999… en la máquina y tiene que redondear a 25)
  const whole = Math.round(Number(value.toFixed(6)));
  const max = isDieStat(stat) ? MAX_FACES : MAX_POINTS;
  return Math.min(max, Math.max(stat === "hp" ? 1 : 0, whole)) + 0;
}
