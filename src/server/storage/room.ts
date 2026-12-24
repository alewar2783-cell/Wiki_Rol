import "server-only";
import { esUsage } from "@/i18n/usage";
import type { createSupabaseServerClient } from "@/server/supabase";

type Client = Awaited<ReturnType<typeof createSupabaseServerClient>>;

/**
 * Por qué no entra un archivo de `bytes` en un mundo, o `null` si entra. Quien manda es la base (políticas
 * `world_assets_room` y `assets_room`): esto evita subir en vano y explica el motivo. Solo el dueño se entera de que es
 * por el lugar; otra persona recibe `generic`, el error de siempre.
 */
export async function roomProblem(
  supabase: Client,
  worldId: string,
  bytes: number,
  generic: string,
): Promise<string | null> {
  const { data: fits } = await supabase.rpc("world_has_room", {
    p_world_id: worldId,
    p_bytes: Math.ceil(bytes),
  });
  if (fits !== false) return null;
  const { data: owned } = await supabase.rpc("my_world_usage");
  const worlds = (owned as { worlds?: { id: string }[] } | null)?.worlds ?? [];
  return worlds.some((world) => world.id === worldId) ? esUsage.noRoom : generic;
}

/**
 * Un archivo ya subido que la base no dejó registrar porque pasa el tope: se borra, si nadie más lo registró, y devuelve
 * el motivo. `null` si el problema era otro: ahí no se toca nada.
 */
export async function dropOverflow(
  supabase: Client,
  input: { worldId: string; assetId: string; paths: string[]; bucket: string; generic: string },
): Promise<string | null> {
  const problem = await roomProblem(supabase, input.worldId, 1, input.generic);
  if (!problem) return null;
  const { data: registered, error } = await supabase
    .from("assets")
    .select("id")
    .eq("id", input.assetId)
    .maybeSingle();
  if (!error && !registered) await supabase.storage.from(input.bucket).remove(input.paths);
  return problem;
}
