import "server-only";
import { readOrThrow } from "@/server/read";
import { createSupabaseServerClient } from "@/server/supabase";

/** Cuántos avisos sin leer tiene quien pregunta en este mundo; null si no lo ve. Se pide seguido: son dos lecturas cortas. */
export async function countUnread(worldSlug: string): Promise<number | null> {
  const supabase = await createSupabaseServerClient();
  const world = await readOrThrow(
    supabase.from("worlds").select("id").eq("slug", worldSlug).maybeSingle(),
    "countUnread.mundo",
  );
  if (!world) return null;
  return (
    (await readOrThrow(
      supabase.rpc("my_unread_notifications", { p_world_id: world.id }),
      "countUnread",
    )) ?? 0
  );
}
