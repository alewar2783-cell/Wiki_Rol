"use server";

import { generateKeyBetween } from "fractional-indexing";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { esBestiary } from "@/i18n/bestiary";
import { factoryRows, type LivePiece } from "@/lib/bestiary/factory";
import {
  pieceDataSchemas,
  pieceFromRow,
  type PieceRow,
  pieceKindSchema,
  pieceNameSchema,
  recipeDataSchema,
  type RecipeRow,
  toLibrary,
  toSaved,
} from "@/lib/bestiary/schema";
import { placedBeasts } from "@/lib/bestiary/placement";
import { MAX_RECIPE_NAME, type Piece, type Saved } from "@/lib/bestiary/types";
import { sameName } from "@/lib/bestiary/words";
import { parseAbilityCombat } from "@/lib/combat/ability-schema";
import type { AbilityCombat } from "@/engines/combat/ability";
import type { Json } from "@/lib/database.types";
import { getCatalogAbilities } from "@/server/queries/abilities";
import { getBestiary, PIECE_COLUMNS, RECIPE_COLUMNS } from "@/server/queries/bestiary";
import { getWorldCombatSettings } from "@/server/queries/combat";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";
import { createSupabaseServerClient } from "@/server/supabase";

// Escribir en el bestiario. Solo el GM, y nunca en «Ver como…»: cada acción comprueba la forma, quién llama y filtra por
// el mundo; la base lo vuelve a vigilar. Una criatura armada no se escribe nunca: solo piezas y recetas.

type Data = NonNullable<Json>;
type Failure = { ok: false; error: string };
type Result<T> = ({ ok: true } & T) | Failure;

const errors = esBestiary.errors;
const failure = (error: string): Failure => ({ ok: false, error });

function fail(code: string | undefined): Failure {
  if (code === "42501") return failure(errors.notAllowed);
  if (code === "54000") return failure(errors.limit);
  if (code === "23505") return failure(errors.repeated);
  if (code === "23514") return failure(errors.tooBig);
  return failure(errors.generic);
}

const idInput = z.uuid();

/** El mundo, si quien llama es su GM y no está en «Ver como…». Todo lo demás recibe la misma respuesta. */
async function gmWorld(slug: string): Promise<{ id: string } | null> {
  if (typeof slug !== "string" || slug.length === 0 || slug.length > 200) return null;
  const world = await getWorldContext(slug);
  if (!world || world.myRole !== "gm" || (await getViewAs(world))) return null;
  return { id: world.id };
}

const refreshPage = () => revalidatePath("/w/[worldSlug]/bestiario", "page");

/** «Empezar con la base»: suma las piezas de fábrica que falten, todas o ninguna. */
export async function loadBestiaryBase(
  worldSlug: string,
): Promise<Result<{ added: number; pieces: Piece[] }>> {
  const world = await gmWorld(worldSlug);
  if (!world) return failure(errors.notAllowed);
  const supabase = await createSupabaseServerClient();
  const { data: live, error: readError } = await supabase
    .from("bestiary_pieces")
    .select("id, kind, name, base_key, position")
    .eq("world_id", world.id)
    .is("deleted_at", null);
  if (readError) return fail(readError.code);
  const rows = factoryRows((live ?? []) as LivePiece[], () => crypto.randomUUID());
  if (rows.length > 0) {
    const { error } = await supabase
      .from("bestiary_pieces")
      .insert(rows.map((row) => ({ ...row, data: row.data as Data, world_id: world.id })));
    if (error) return fail(error.code);
  }
  refreshPage();
  return { ok: true, added: rows.length, pieces: (await getBestiary(world.id)).pieces };
}

const pieceInput = z.strictObject({
  /** null: es nueva. */
  id: idInput.nullable(),
  kind: pieceKindSchema,
  name: pieceNameSchema,
  data: z.unknown(),
  /** Duplicar: va justo después de esta. */
  afterId: idInput.optional(),
});
export type SavePieceInput = z.input<typeof pieceInput>;

/** Crear o editar una pieza. */
export async function savePiece(
  worldSlug: string,
  input: SavePieceInput,
): Promise<Result<{ piece: Piece }>> {
  const parsed = pieceInput.safeParse(input);
  const data = parsed.success
    ? pieceDataSchemas[parsed.data.kind].safeParse(parsed.data.data)
    : null;
  if (!parsed.success || !data?.success) return failure(errors.invalid);
  const world = await gmWorld(worldSlug);
  if (!world) return failure(errors.notAllowed);
  const { id, kind, name, afterId } = parsed.data;

  const supabase = await createSupabaseServerClient();
  const { data: siblings, error: readError } = await supabase
    .from("bestiary_pieces")
    .select("id, name, position")
    .eq("world_id", world.id)
    .eq("kind", kind)
    .is("deleted_at", null)
    .order("position");
  if (readError) return fail(readError.code);
  if (siblings.some((one) => one.id !== id && sameName(one.name, name))) {
    return failure(errors.repeated);
  }

  const values = { name, data: data.data as Data };
  let query;
  if (id) {
    query = supabase
      .from("bestiary_pieces")
      .update(values)
      .eq("world_id", world.id)
      .eq("kind", kind)
      .eq("id", id)
      .is("deleted_at", null);
  } else {
    const at = afterId ? siblings.findIndex((one) => one.id === afterId) : -1;
    const before = siblings[at >= 0 ? at : siblings.length - 1]?.position ?? null;
    const after = at >= 0 ? (siblings[at + 1]?.position ?? null) : null;
    // (dos piezas con la misma posición, raro pero posible: va al final)
    const position =
      before !== null && after !== null && before >= after
        ? generateKeyBetween(siblings.at(-1)?.position ?? null, null)
        : generateKeyBetween(before, after);
    query = supabase
      .from("bestiary_pieces")
      .insert({ ...values, world_id: world.id, kind, position });
  }
  const { data: rows, error } = await query.select(PIECE_COLUMNS);
  if (error) return fail(error.code);
  const piece = rows[0] && pieceFromRow(rows[0] as PieceRow);
  if (!piece) return failure(errors.notFound);
  refreshPage();
  return { ok: true, piece };
}

const flagsInput = z
  .strictObject({ starred: z.boolean(), hidden: z.boolean() })
  .partial()
  .refine((flags) => Object.keys(flags).length > 0);

/** La estrella de favorita y «Ocultar del armador». */
export async function setPieceFlags(
  worldSlug: string,
  pieceId: string,
  flags: { starred?: boolean; hidden?: boolean },
): Promise<Result<object>> {
  const parsed = flagsInput.safeParse(flags);
  if (!parsed.success || !idInput.safeParse(pieceId).success) return failure(errors.invalid);
  const world = await gmWorld(worldSlug);
  if (!world) return failure(errors.notAllowed);
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("bestiary_pieces")
    .update(
      Object.fromEntries(
        Object.entries(parsed.data).filter(([, value]) => value !== undefined),
      ) as { starred?: boolean; hidden?: boolean },
    )
    .eq("world_id", world.id)
    .eq("id", pieceId)
    .is("deleted_at", null)
    .select("id");
  if (error) return fail(error.code);
  if (data.length === 0) return failure(errors.notFound);
  refreshPage();
  return { ok: true };
}

/** Borrar (con `deleted` en false, «Deshacer»). Nada más se toca: lo que nombraba a la pieza la saltea. */
export async function setBestiaryDeleted(
  worldSlug: string,
  what: "piece" | "recipe",
  id: string,
  deleted: boolean,
): Promise<Result<object>> {
  if (!idInput.safeParse(id).success || typeof deleted !== "boolean") {
    return failure(errors.invalid);
  }
  const world = await gmWorld(worldSlug);
  if (!world) return failure(errors.notAllowed);
  const supabase = await createSupabaseServerClient();
  const change = { deleted_at: deleted ? new Date().toISOString() : null };
  const { data, error } = await (
    what === "piece"
      ? supabase.from("bestiary_pieces").update(change)
      : supabase.from("bestiary_recipes").update(change)
  )
    .eq("world_id", world.id)
    .eq("id", id)
    .select("id");
  if (error) return fail(error.code);
  if (data.length === 0) return failure(errors.notFound);
  refreshPage();
  return { ok: true };
}

const recipeInput = z.strictObject({
  id: idInput.nullable(),
  kind: z.enum(["combo", "group"]),
  name: z.string().trim().max(MAX_RECIPE_NAME),
  data: recipeDataSchema,
});
export type SaveRecipeInput = z.input<typeof recipeInput>;

/** Guardar una combinación o un grupo: la receta, nunca las criaturas. Lo nuevo va primero. */
export async function saveRecipe(
  worldSlug: string,
  input: SaveRecipeInput,
): Promise<Result<{ saved: Saved }>> {
  const parsed = recipeInput.safeParse(input);
  if (!parsed.success) return failure(errors.invalid);
  const { id, kind, name, data } = parsed.data;
  if (kind === "group" ? !name : data.items.length !== 1) return failure(errors.invalid);
  const world = await gmWorld(worldSlug);
  if (!world) return failure(errors.notAllowed);
  const supabase = await createSupabaseServerClient();
  const values = { name, data: data as Data };
  let query;
  if (id) {
    query = supabase
      .from("bestiary_recipes")
      .update(values)
      .eq("world_id", world.id)
      .eq("kind", kind)
      .eq("id", id)
      .is("deleted_at", null);
  } else {
    const { data: first, error } = await supabase
      .from("bestiary_recipes")
      .select("position")
      .eq("world_id", world.id)
      .order("position")
      .limit(1);
    if (error) return fail(error.code);
    query = supabase.from("bestiary_recipes").insert({
      ...values,
      world_id: world.id,
      kind,
      position: generateKeyBetween(null, first[0]?.position ?? null),
    });
  }
  const { data: rows, error } = await query.select(RECIPE_COLUMNS);
  if (error) return fail(error.code);
  if (rows.length === 0) return failure(errors.notFound);
  refreshPage();
  return { ok: true, saved: toSaved(rows as RecipeRow[]) };
}

export type CatalogChoice = {
  id: string;
  name: string;
  text: string;
  combat: AbilityCombat | null;
  manaCost: number;
  uses: number | null;
};

/** Las habilidades del catálogo del mundo, para traer una al bestiario (se copia; después van por separado). */
export async function listAbilitiesToBring(
  worldSlug: string,
): Promise<Result<{ abilities: CatalogChoice[] }>> {
  const world = await gmWorld(worldSlug);
  if (!world) return failure(errors.notAllowed);
  const [catalog, { statMap }] = await Promise.all([
    getCatalogAbilities(world.id),
    getWorldCombatSettings(world.id),
  ]);
  return {
    ok: true,
    abilities: catalog.map((one) => ({
      id: one.id,
      name: one.name.slice(0, 60),
      text: (one.description ?? "").slice(0, 1000),
      combat: one.combat ? parseAbilityCombat(one.combat) : null,
      manaCost: one.costs.reduce(
        (sum, cost) =>
          cost.kind === "resource" && cost.key === statMap.mana ? sum + cost.amount : sum,
        0,
      ),
      uses: one.usesMax ?? null,
    })),
  };
}

const placeInput = z.strictObject({
  playthroughId: idInput,
  items: recipeDataSchema.shape.items,
});

/**
 * «Poner en la partida»: cada criatura queda como mini-ficha suelta, que solo ve el GM. Los números se calculan acá con las
 * piezas guardadas, no con lo que mande el navegador. Entran todas o ninguna.
 */
export async function placeBeasts(
  worldSlug: string,
  input: z.input<typeof placeInput>,
): Promise<Result<{ placed: number }>> {
  const parsed = placeInput.safeParse(input);
  if (!parsed.success) return failure(errors.invalid);
  const world = await gmWorld(worldSlug);
  if (!world) return failure(errors.notAllowed);
  const { playthroughId, items } = parsed.data;
  const supabase = await createSupabaseServerClient();
  const { data: playthrough } = await supabase
    .from("playthroughs")
    .select("id")
    .eq("id", playthroughId)
    .eq("world_id", world.id)
    .is("deleted_at", null)
    .maybeSingle();
  if (!playthrough) return failure(errors.noPlaythrough);
  const beasts = placedBeasts(toLibrary((await getBestiary(world.id)).pieces), items);
  if (beasts.length === 0) return failure(errors.notFound);
  const { error } = await supabase.rpc("place_beasts", {
    p_playthrough_id: playthroughId,
    p_beasts: beasts.map(({ name, fields, abilities }) => ({ name, fields, abilities })) as Data,
  });
  if (error?.message === "mini_limit") return failure(errors.noSpace);
  if (error?.code === "22023") return failure(errors.invalid);
  if (error) return fail(error.code);
  revalidatePath("/w/[worldSlug]/fichas", "page");
  return { ok: true, placed: beasts.length };
}
