import "server-only";
import { readSegment } from "@/lib/address";
import { readOrThrow } from "@/server/read";
import { createSupabaseServerClient } from "@/server/supabase";

// Direcciones lindas (T11). Todo lo decide la base con los permisos de quien pregunta: algo oculto y algo que no existe dan
// la misma lista vacía. En «Ver como…» se resuelve como el GM, igual que el código.

/** Una de las cosas a las que lleva una dirección. */
export type AddressMatch = { id: string; name: string; note: string };

/** Las fichas de `/fichas/<partida>/<nombre>` que ve quien pregunta: ninguna, una, o varias con la misma dirección. */
export async function findSheets(
  worldSlug: string,
  playthrough: string,
  name: string,
): Promise<AddressMatch[]> {
  const [scope, character] = [readSegment(playthrough), readSegment(name)];
  if (!scope || !character) return [];
  const supabase = await createSupabaseServerClient();
  const rows = await readOrThrow(
    supabase.rpc("resolve_sheet_address", {
      p_world_slug: worldSlug,
      p_playthrough: scope,
      p_name: character,
    }),
    "findSheets",
  );
  return (rows ?? []).map((row) => ({
    id: row.id,
    name: row.character_name,
    note: `${row.playthrough_name} · ${row.campaign_name}`,
  }));
}

/** La dirección linda de una ficha («los-lobos/lyra»); null si le queda el código. Sin ella la ficha se abre igual. */
export async function getSheetAddress(sheetId: string): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  return readOrThrow(
    supabase.rpc("get_sheet_address", { p_sheet_id: sheetId }),
    "getSheetAddress",
  ).catch(() => null);
}
