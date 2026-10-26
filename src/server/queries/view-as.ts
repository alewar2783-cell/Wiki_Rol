import "server-only";
import { cookies } from "next/headers";
import type { WorldContext } from "@/server/queries/worlds";

/** Cookie que recuerda "Ver como…" del GM: "{world_id}:{participation_id}". */
export const VIEW_AS_COOKIE = "wiki-view-as";

/**
 * ¿El GM está viendo este mundo como un personaje? (ROLE-08). Solo cuenta para el GM y para
 * una participación de este mundo; cualquier otra cosa en la cookie se ignora. Igualmente, la
 * base de datos vuelve a comprobar que quien pide "ver como" es el GM.
 */
export async function getViewAs(
  world: WorldContext,
): Promise<{ id: string; label: string } | null> {
  if (world.myRole !== "gm") return null;
  const value = (await cookies()).get(VIEW_AS_COOKIE)?.value ?? "";
  const [worldId, participationId] = value.split(":");
  if (worldId !== world.id || !participationId) return null;
  return world.viewAsOptions.find((option) => option.id === participationId) ?? null;
}
