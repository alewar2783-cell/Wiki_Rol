import { z } from "zod";

import { abilityCombatSchema } from "@/lib/combat/ability-schema";
import {
  BEAST_STATS,
  type BeastGroup,
  type GroupItem,
  type Library,
  MAX_COUNT,
  MAX_FACES,
  MAX_NAME,
  MAX_POINTS,
  MAX_RECIPE_NAME,
  type Piece,
  PIECE_KINDS,
  type PieceDataMap,
  type PieceKind,
  type Recipe,
  type Saved,
} from "./types";

// La forma de lo que se guarda en `data` de cada fila. Lo que se lee de la base (o del navegador) se valida acá;
// los campos con valor por defecto permiten sumar otros más adelante sin tocar lo guardado.

const id = z.uuid();
const ids = (max: number) =>
  z
    .array(id)
    .max(max)
    .refine((list) => new Set(list).size === list.length);
const line = z.string().trim().max(300).default("");
const icon = z
  .string()
  .regex(/^[a-z][a-z0-9-]{0,40}$/)
  .nullable()
  .default(null);

const points = z.number().int().min(0).max(MAX_POINTS);
const faces = z.number().int().min(0).max(MAX_FACES);
const statsShape = {
  hp: points.min(1),
  mana: points,
  v: faces,
  precision: faces,
  f: faces,
  dmg: faces,
  dmgD: faces,
  dmgM: faces,
};
const stat = z.enum(BEAST_STATS);
const amount = z.number().min(-MAX_POINTS).max(MAX_POINTS);
const changes = z
  .array(z.strictObject({ stat, op: z.enum(["mul", "add", "set"]), value: amount }))
  .max(16)
  .default([]);
/** El equipo solo suma o resta: lo que multiplica es el material. */
const sums = z
  .array(z.strictObject({ stat, op: z.literal("add"), value: amount }))
  .max(16)
  .default([]);

export const pieceDataSchemas = {
  species: z.strictObject({
    icon,
    gender: z.enum(["m", "f"]),
    typeId: id.nullable().default(null),
    stats: z.strictObject(statsShape),
    abilities: ids(20).default([]),
    description: z.string().trim().max(600).default(""),
    weakness: line,
    fights: line,
    loot: line,
    image: id.nullable().default(null),
  }),
  modifier: z.strictObject({
    icon,
    feminine: z.string().trim().max(MAX_NAME).default(""),
    groupId: id.nullable().default(null),
    changes,
    abilityId: id.nullable().default(null),
    rule: line,
    description: z.string().trim().max(600).default(""),
    before: z.boolean().default(false),
  }),
  gear: z.strictObject({ icon, changes: sums, common: ids(20).default([]) }),
  material: z.strictObject({
    icon,
    factor: z.number().min(0).max(100),
    changes: sums,
    rule: line,
    aliases: z.array(z.string().trim().min(1).max(MAX_NAME)).max(10).default([]),
  }),
  ability: z.strictObject({
    icon,
    text: z.string().trim().max(1000).default(""),
    combat: abilityCombatSchema.nullable().default(null),
    manaCost: points.default(0),
    uses: z.number().int().min(1).max(999).nullable().default(null),
  }),
  type: z.strictObject({ icon, tone: z.number().int().min(1).max(8).default(8) }),
  group: z.strictObject({ single: z.boolean().default(false) }),
} satisfies { [K in PieceKind]: z.ZodType<PieceDataMap[K]> };

export const pieceKindSchema = z.enum(PIECE_KINDS);
export const pieceNameSchema = z.string().trim().min(1).max(MAX_NAME);

export const recipeSchema = z.strictObject({
  species: id.nullable(),
  mods: ids(20),
  gear: z.array(z.tuple([id, id])).max(20),
  abilities: ids(20),
  adjust: z.strictObject(statsShape).partial(),
  name: z.string().trim().max(MAX_RECIPE_NAME),
  fights: z.string().trim().max(300),
  loot: z.string().trim().max(300),
}) satisfies z.ZodType<Recipe>;
const itemSchema = z.strictObject({
  recipe: recipeSchema,
  count: z.number().int().min(1).max(MAX_COUNT),
}) satisfies z.ZodType<GroupItem>;
/** Lo guardado en `bestiary_recipes.data`: una combinación es un solo renglón. */
export const recipeDataSchema = z.strictObject({
  items: z.array(itemSchema).min(1).max(20),
  fights: line,
  loot: line,
});
/** Un grupo a medio armar: puede estar vacío. */
export const groupSchema = z.strictObject({
  name: z.string().trim().max(MAX_RECIPE_NAME),
  items: z.array(itemSchema).max(20),
  fights: z.string().trim().max(300),
  loot: z.string().trim().max(300),
}) satisfies z.ZodType<BeastGroup>;

export type PieceRow = {
  id: string;
  kind: string;
  name: string;
  data: unknown;
  base_key: string | null;
  starred: boolean;
  hidden: boolean;
  position: string;
};
export type RecipeRow = {
  id: string;
  kind: string;
  name: string;
  data: unknown;
  position: string;
};

/** Una fila como pieza; null si lo guardado no se entiende (se ignora, no rompe la pantalla). */
export function pieceFromRow(row: PieceRow): Piece | null {
  const kind = pieceKindSchema.safeParse(row.kind);
  if (!kind.success) return null;
  const data = pieceDataSchemas[kind.data].safeParse(row.data);
  if (!data.success) return null;
  return {
    ...data.data,
    kind: kind.data,
    id: row.id,
    name: row.name,
    hidden: row.hidden,
    starred: row.starred,
    baseKey: row.base_key,
    position: row.position,
  } as Piece;
}

const byPosition = (a: { position: string; id: string }, b: { position: string; id: string }) =>
  a.position < b.position ? -1 : a.position > b.position ? 1 : a.id < b.id ? -1 : 1;

/** Las piezas ordenadas y separadas por clase. */
export function toLibrary(pieces: readonly Piece[]): Library {
  const library: Library = {
    species: [],
    modifier: [],
    gear: [],
    material: [],
    ability: [],
    type: [],
    group: [],
  };
  for (const piece of [...pieces].sort(byPosition)) (library[piece.kind] as Piece[]).push(piece);
  return library;
}

export function toSaved(rows: readonly RecipeRow[]): Saved {
  const saved: Saved = { combos: [], groups: [] };
  for (const row of [...rows].sort(byPosition)) {
    const data = recipeDataSchema.safeParse(row.data);
    if (!data.success) continue;
    const { items, fights, loot } = data.data;
    if (row.kind === "group") {
      saved.groups.push({
        id: row.id,
        position: row.position,
        name: row.name,
        items,
        fights,
        loot,
      });
    } else {
      saved.combos.push({ id: row.id, position: row.position, recipe: items[0]!.recipe });
    }
  }
  return saved;
}

/** Los datos de una pieza sin lo que va en columnas aparte. */
export function dataOf<K extends PieceKind>(piece: Piece<K>): PieceDataMap[K] {
  const { id, kind, name, hidden, starred, baseKey, position, ...data } = piece;
  void [id, kind, name, hidden, starred, baseKey, position];
  return data as unknown as PieceDataMap[K];
}
