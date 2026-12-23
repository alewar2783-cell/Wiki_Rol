import "server-only";
import { menuKey, type WorldMenu } from "@/lib/panels/menu";
import type { PlaythroughScope } from "@/lib/scope/playthrough-scope";
import { getLooseExtras } from "@/server/queries/loose";
import { getWorldTree } from "@/server/queries/pages";
import { getPlaythroughScope, scopeTree } from "@/server/queries/playthrough-scope";
import { getViewAs } from "@/server/queries/view-as";
import { splitDiaries } from "@/server/queries/workspace";
import type { WorldContext } from "@/server/queries/worlds";

export const menuKeyOf = (
  world: WorldContext,
  viewAs: { id: string } | null,
  scope: PlaythroughScope | null,
): string =>
  menuKey({
    worldId: world.id,
    isGm: world.myRole === "gm",
    viewAs: viewAs?.id ?? null,
    scope: scope?.playthroughId ?? null,
    participation: world.activeParticipationId,
  });

/** El menú del mundo como lo ve quien pregunta: con «Ver como…», el de ese personaje; con el filtro por partida, recortado. */
export async function getWorldMenu(world: WorldContext): Promise<WorldMenu> {
  const viewAs = await getViewAs(world);
  const scope = await getPlaythroughScope(world, viewAs);
  const full = await scopeTree(world.id, await getWorldTree(world.id, viewAs?.id), scope);
  // Los diarios no van en la Wiki: se separan del árbol y se listan en Personajes
  const { tree, diaries, apart } = await splitDiaries(world.id, full);
  return {
    key: menuKeyOf(world, viewAs, scope),
    tree,
    diaries,
    // Al jugador no se le ofrecen: sus fichas ya están en Personajes
    apart: world.myRole === "gm" && !viewAs ? apart : [],
    loose: await getLooseExtras(world, tree, viewAs?.id),
  };
}
