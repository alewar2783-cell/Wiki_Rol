import "server-only";
import { refresh, revalidatePath } from "next/cache";
import { z } from "zod";
import { es } from "@/i18n/es";
import { esDungeons } from "@/i18n/dungeons";
import { getPlayContext } from "@/server/queries/dungeon-play";
import { getWorldContext } from "@/server/queries/worlds";
import { createSupabaseServerClient } from "@/server/supabase";

// Lo común a todas las acciones de «Dirigir» (estado de salas, niebla pintada, fichas): cómo se corre una
// escritura sobre la partida en curso y cómo se traducen sus resultados. Vive aparte porque un archivo
// «use server» solo puede exportar acciones. Cada escritura encadena `.select(...)`: un cambio que RLS deja
// en 0 filas no devuelve error, así que 0 filas cuenta como fallo donde la fila tiene que existir.

export type PlayOutcome = { ok: true } | { ok: false; error: string };

export type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;
export type DbError = { code?: string; message?: string };
type Written = { error: DbError | null; data: unknown[] | null };
type Target = { worldId: string; playthroughId: string };

export const errors = esDungeons.errors;
export const failure = (error: string) => ({ ok: false as const, error });
export const invalid = () => failure(errors.invalid);

/** Traduce el error de la base: 23514 = valor no válido o sala de otra mazmorra; lo demás (RLS, otro mundo, …) = failed. */
export function fail(error: DbError) {
  if (error.code === "23514") return failure(errors.invalid);
  return failure(errors.failed);
}

/** Termina bien: refresca la pantalla y las dos pantallas de mazmorras. */
export function done(): PlayOutcome {
  refresh();
  revalidatePath("/w/[worldSlug]/mazmorras", "page");
  revalidatePath("/w/[worldSlug]/mazmorras/[dungeonId]", "page");
  return { ok: true };
}

/** Resultado de una escritura que pidió `.select(...)`; 0 filas = no se pudo. */
export function settle(result: Written): PlayOutcome {
  if (result.error) return fail(result.error);
  if (!result.data || result.data.length === 0) return failure(errors.failed);
  return done();
}

/**
 * Corre una escritura sobre la partida en curso: solo el GM del mundo, fuera de «Ver como…» (que es para
 * mirar) y con una partida en curso (si no, no hay a quién anotarle el estado). La partida (y el mundo) las
 * decide el servidor, nunca el cliente.
 */
export async function run(
  worldSlug: string,
  write: (supabase: Supabase, target: Target) => Promise<PlayOutcome>,
): Promise<PlayOutcome> {
  const world = await getWorldContext(worldSlug);
  if (!world || world.myRole !== "gm") return failure(errors.onlyGm);
  const context = await getPlayContext(world);
  if (context.reason === "view-as") return failure(es.dice.errors.viewAs);
  if (context.reason !== null) return failure(esDungeons.play.errors.noPlaythrough);
  return write(await createSupabaseServerClient(), {
    worldId: world.id,
    playthroughId: context.playthroughId,
  });
}

export const worldSlugSchema = z.string().min(1).max(100);
export const base = z.object({ worldSlug: worldSlugSchema });
