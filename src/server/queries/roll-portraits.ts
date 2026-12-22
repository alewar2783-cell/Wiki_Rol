import "server-only";
import { UUID } from "@/lib/theme/schema";
import { readOrThrow } from "@/server/read";
import { createSupabaseServerClient } from "@/server/supabase";

/**
 * Los retratos para el registro de tiradas: solo de los nombres que ya están en esas tiradas, y solo lo que RLS deja leer. El
 * registro no trae el id del personaje, así que si dos se llaman igual no se elige ninguno (queda la inicial).
 */
export async function getRollPortraits(
  worldSlug: string,
  playthroughId: string,
  names: ReadonlySet<string>,
): Promise<Record<string, string>> {
  const supabase = await createSupabaseServerClient();
  const rows = await readOrThrow(
    supabase
      .from("participations")
      .select("characters(id, name, portrait_asset_id)")
      .eq("playthrough_id", playthroughId),
    "getRollPortraits",
  );
  const byName = new Map<string, { id: string; asset: string | null } | null>();
  for (const { characters: one } of rows ?? []) {
    if (!one || !names.has(one.name)) continue;
    const seen = byName.get(one.name);
    byName.set(
      one.name,
      seen === undefined || seen?.id === one.id
        ? { id: one.id, asset: one.portrait_asset_id }
        : null,
    );
  }
  return Object.fromEntries(
    [...byName].flatMap(([name, one]) =>
      one?.asset && UUID.test(one.asset) ? [[name, `/w/${worldSlug}/imagen/${one.asset}`]] : [],
    ),
  );
}
