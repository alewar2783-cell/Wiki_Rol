import "server-only";
import { refresh, revalidatePath } from "next/cache";
import { es } from "@/i18n/es";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";

// Lo que comparten las acciones de anclas y tableros. No es un archivo "use server": estas funciones
// no se pueden llamar desde el navegador.

export type BoardsResult = { ok: true; id?: string } | { ok: false; error: string };

const errors = es.boards.errors;

export const failure = (error: string): { ok: false; error: string } => ({ ok: false, error });
export const invalid = () => failure(errors.invalid);
/** Inexistente, de otro mundo o en la papelera: la misma respuesta. */
export const notFound = () => failure(errors.notFound);

/** Traduce el error de la base. */
export function fail(code: string | undefined) {
  if (code === "42501") return failure(errors.notAllowed);
  if (code === "54000") return failure(errors.limit);
  if (["22023", "23503", "23505", "23514"].includes(code ?? "")) return invalid();
  return failure(errors.generic);
}

export function done(id?: string): BoardsResult {
  refresh();
  revalidatePath("/w/[worldSlug]", "layout");
  return id === undefined ? { ok: true } : { ok: true, id };
}

/** Resultado de un UPDATE o DELETE con `.select("id")`: 0 filas no es éxito. */
export function settle(
  result: { data: unknown[] | null; error: { code?: string } | null },
  id?: string,
): BoardsResult {
  if (result.error) return fail(result.error.code);
  if (!result.data?.length) return notFound();
  return done(id);
}

/** El mundo, si quien llama es su GM y no está en «Ver como…»; si no, el motivo. */
export async function gmWorld(
  slug: string,
): Promise<{ world: { id: string } } | { error: { ok: false; error: string } }> {
  if (typeof slug !== "string" || slug.length === 0 || slug.length > 200) {
    return { error: invalid() };
  }
  const world = await getWorldContext(slug);
  if (!world || world.myRole !== "gm") return { error: failure(errors.notAllowed) };
  if (await getViewAs(world)) return { error: failure(errors.viewAs) };
  return { world: { id: world.id } };
}
