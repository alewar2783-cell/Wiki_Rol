"use server";

import { z } from "zod";
import { es } from "@/i18n/es";
import type { Json } from "@/lib/database.types";
import { effectRecipeSchema } from "@/lib/sheets/effects-recipe";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";
import { createSupabaseServerClient } from "@/server/supabase";

// Efectos de la ficha: renglones, efectos temporales, rondas y la receta. Quién puede qué (y qué
// ve cada quien) lo decide la base de datos; aquí solo se preparan los datos. La pantalla se
// refresca sola con el aviso de la ficha.

export type EffectOutcome<Extra extends object = object> =
  ({ ok: true } & Extra) | { ok: false; error: string };

type RpcError = { code?: string; hint?: string | null; message?: string };
type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;
type RpcResult = { data?: unknown; error: RpcError | null };

const failure = (error: string) => ({ ok: false as const, error });
const invalid = () => failure(es.effects.errors.invalid);

/** Los errores con un mensaje para mostrar: el hint de un P0001 y el texto de un 22023 de la base. */
function effectFailure(error: RpcError) {
  if (error.code === "P0001" && error.hint) return failure(error.hint);
  if (error.code === "42501") return failure(es.effects.errors.notYours);
  if (error.code === "22023") return error.message ? failure(error.message) : invalid();
  if (error.code === "23514") return invalid();
  return failure(es.effects.errors.generic);
}

/** Ejecuta una escritura, salvo en "Ver como…", que es para mirar. */
async function run<Extra extends object = object>(
  worldSlug: string,
  rpc: (supabase: Supabase, worldId: string) => PromiseLike<RpcResult>,
  extra?: (data: unknown) => Extra,
): Promise<EffectOutcome<Extra>> {
  const world = await getWorldContext(worldSlug);
  if (!world) return failure(es.effects.errors.notYours);
  if (await getViewAs(world)) return failure(es.dice.errors.viewAs);
  const result = await rpc(await createSupabaseServerClient(), world.id);
  if (result.error) return effectFailure(result.error);
  return { ok: true, ...(extra ? extra(result.data) : ({} as Extra)) };
}

const worldSlugSchema = z.string().min(1).max(100);
const lineSchema = z.strictObject({
  target: z.string().regex(/^[a-z0-9_]{1,60}$/),
  step: z.string().regex(/^[a-z0-9_]{1,30}$/),
  value: z.number().min(-1_000_000).max(1_000_000),
  hidden: z.boolean().optional(),
});
const linesSchema = z.array(lineSchema).max(20);
const nameSchema = z.string().trim().min(1).max(80);

const setLinesInput = z.object({
  worldSlug: worldSlugSchema,
  sourceKind: z.enum([
    "item",
    "status",
    "temp",
    "catalog",
    "ability_passive",
    "ability_use",
    "catalog_ability_passive",
    "catalog_ability_use",
  ]),
  sourceId: z.uuid(),
  lines: linesSchema,
});

/** Reemplaza los renglones de un objeto, estado, temporal, habilidad u objeto o habilidad del catálogo. */
export async function setEffectLines(raw: z.input<typeof setLinesInput>): Promise<EffectOutcome> {
  const parsed = setLinesInput.safeParse(raw);
  if (!parsed.success) return invalid();
  const { worldSlug, sourceKind, sourceId, lines } = parsed.data;
  return run(worldSlug, (supabase) =>
    supabase.rpc("set_effect_lines", {
      p_source_kind: sourceKind,
      p_source_id: sourceId,
      p_lines: lines as unknown as Json,
    }),
  );
}

const hiddenInput = z.object({ worldSlug: worldSlugSchema, lineId: z.uuid(), hidden: z.boolean() });

/** El GM oculta el origen de un renglón al jugador, o vuelve a mostrarlo. */
export async function setEffectLineHidden(
  raw: z.input<typeof hiddenInput>,
): Promise<EffectOutcome> {
  const parsed = hiddenInput.safeParse(raw);
  if (!parsed.success) return invalid();
  const { worldSlug, lineId, hidden } = parsed.data;
  return run(worldSlug, (supabase) =>
    supabase.rpc("set_effect_line_hidden", { p_line_id: lineId, p_hidden: hidden }),
  );
}

const addTempInput = z
  .object({
    worldSlug: worldSlugSchema,
    sheetId: z.uuid(),
    name: nameSchema,
    durationKind: z.enum(["rounds", "rest"]),
    rounds: z.number().int().min(0).max(9999).optional(),
    lines: linesSchema.optional(),
  })
  .refine((input) => input.durationKind === "rest" || input.rounds !== undefined);

/** Crea un efecto temporal (una bendición, una furia) con sus renglones. */
export async function addTempEffect(raw: z.input<typeof addTempInput>): Promise<EffectOutcome> {
  const parsed = addTempInput.safeParse(raw);
  if (!parsed.success) return invalid();
  const { worldSlug, sheetId, name, durationKind, rounds, lines } = parsed.data;
  return run(worldSlug, (supabase) =>
    supabase.rpc("add_temp_effect", {
      p_sheet_id: sheetId,
      p_name: name,
      p_duration_kind: durationKind,
      p_rounds: rounds ?? 0,
      p_lines: (lines ?? []) as unknown as Json,
    }),
  );
}

const updateTempInput = z.object({
  worldSlug: worldSlugSchema,
  id: z.uuid(),
  patch: z.strictObject({
    name: nameSchema.optional(),
    roundsLeft: z.number().int().min(0).max(9999).optional(),
    isActive: z.boolean().optional(),
  }),
});

/** Cambia el nombre, las rondas que quedan o si un temporal está activo. */
export async function updateTempEffect(
  raw: z.input<typeof updateTempInput>,
): Promise<EffectOutcome> {
  const parsed = updateTempInput.safeParse(raw);
  if (!parsed.success) return invalid();
  const { worldSlug, id, patch } = parsed.data;
  return run(worldSlug, (supabase) =>
    supabase.rpc("update_temp_effect", { p_id: id, p_patch: patch as unknown as Json }),
  );
}

const removeTempInput = z.object({ worldSlug: worldSlugSchema, id: z.uuid() });

export async function removeTempEffect(
  raw: z.input<typeof removeTempInput>,
): Promise<EffectOutcome> {
  const parsed = removeTempInput.safeParse(raw);
  if (!parsed.success) return invalid();
  const { worldSlug, id } = parsed.data;
  return run(worldSlug, (supabase) => supabase.rpc("remove_temp_effect", { p_id: id }));
}

const sheetInput = z.object({ worldSlug: worldSlugSchema, sheetId: z.uuid() });

/** Un número entero que viene de la base; cualquier otra cosa cuenta como 0. */
const countOf = (value: unknown) => (typeof value === "number" && value > 0 ? value : 0);
const namesOf = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((name): name is string => typeof name === "string") : [];
const objectOf = (data: unknown): Record<string, unknown> =>
  typeof data === "object" && data !== null && !Array.isArray(data)
    ? (data as Record<string, unknown>)
    : {};

/**
 * Pasa una ronda: los temporales por rondas pierden una y las habilidades «cada ronda» recuperan sus usos.
 * Devuelve los nombres de los que vencieron, cuántos usos se recuperaron y qué mini-fichas terminaron.
 */
export async function advanceRound(
  raw: z.input<typeof sheetInput>,
): Promise<EffectOutcome<{ expired: string[]; recovered: number; minisEnded: string[] }>> {
  const parsed = sheetInput.safeParse(raw);
  if (!parsed.success) return invalid();
  const { worldSlug, sheetId } = parsed.data;
  return run(
    worldSlug,
    (supabase) => supabase.rpc("advance_sheet_round", { p_sheet_id: sheetId }),
    (data) => {
      const { expired, recovered, minisEnded } = objectOf(data);
      return {
        expired: namesOf(expired),
        recovered: countOf(recovered),
        minisEnded: namesOf(minisEnded),
      };
    },
  );
}

/** Descansar: apaga los temporales «hasta descansar» y recupera usos. Devuelve cuántos de cada cosa. */
export async function restSheet(
  raw: z.input<typeof sheetInput>,
): Promise<EffectOutcome<{ ended: number; recovered: number; minisEnded: string[] }>> {
  const parsed = sheetInput.safeParse(raw);
  if (!parsed.success) return invalid();
  const { worldSlug, sheetId } = parsed.data;
  return run(
    worldSlug,
    (supabase) => supabase.rpc("rest_sheet", { p_sheet_id: sheetId }),
    (data) => {
      const { ended, recovered, minisEnded } = objectOf(data);
      return {
        ended: countOf(ended),
        recovered: countOf(recovered),
        minisEnded: namesOf(minisEnded),
      };
    },
  );
}

const worldRecipeInput = z.object({ worldSlug: worldSlugSchema, recipe: effectRecipeSchema });

/** El GM cambia la receta de efectos del mundo. */
export async function setWorldRecipe(
  raw: z.input<typeof worldRecipeInput>,
): Promise<EffectOutcome> {
  const parsed = worldRecipeInput.safeParse(raw);
  if (!parsed.success) return invalid();
  const { worldSlug, recipe } = parsed.data;
  return run(worldSlug, (supabase, worldId) =>
    supabase.rpc("set_world_effect_recipe", {
      p_world_id: worldId,
      p_recipe: recipe as unknown as Json,
    }),
  );
}

const sheetRecipeInput = z.object({
  worldSlug: worldSlugSchema,
  sheetId: z.uuid(),
  /** Nulo: la ficha vuelve a seguir la receta del mundo. */
  recipe: effectRecipeSchema.nullable(),
});

/** Quien juega la ficha (o el GM) le pone su propia receta, o la devuelve a la del mundo. */
export async function setSheetRecipe(
  raw: z.input<typeof sheetRecipeInput>,
): Promise<EffectOutcome> {
  const parsed = sheetRecipeInput.safeParse(raw);
  if (!parsed.success) return invalid();
  const { worldSlug, sheetId, recipe } = parsed.data;
  return run(worldSlug, (supabase) =>
    supabase.rpc("set_sheet_effect_recipe", {
      p_sheet_id: sheetId,
      p_recipe: recipe as unknown as Json,
    }),
  );
}
