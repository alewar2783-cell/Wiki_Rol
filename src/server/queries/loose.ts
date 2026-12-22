import "server-only";
import { type LooseExtras, noExtras } from "@/lib/panels/loose";
import { listBoards } from "@/server/queries/boards";
import type { TreeNode } from "@/server/queries/pages";
import { createSupabaseServerClient } from "@/server/supabase";

const CHUNK = 100; // los ids viajan en la dirección de la consulta

/**
 * Lo que «Sin agrupar» necesita además del árbol: los tableros que ve la persona y qué páginas sueltas llevan audio o imagen.
 * Los bloques se leen con los permisos de quien mira: uno oculto no llega y no cuenta. En «Ver como…» esa lectura saldría con
 * los permisos del GM, así que no se hace. Si algo falla, falta el filtro: no se rompe la lista.
 */
export async function getLooseExtras(
  world: { id: string; slug: string },
  tree: readonly TreeNode[],
  viewAs?: string | null,
): Promise<LooseExtras> {
  const ids = tree.filter((node) => node.kind !== "folder").map((node) => node.id);
  const [boards, media] = await Promise.all([
    listBoards(world.id, viewAs).catch(() => []),
    viewAs ? noExtras.media : looseMedia(ids),
  ]);
  return {
    boards: boards.map((board) => ({
      id: board.id,
      title: board.name,
      href: `/w/${world.slug}/tableros/${board.id}`,
      kind: board.kind,
    })),
    media,
  };
}

async function looseMedia(ids: string[]): Promise<LooseExtras["media"]> {
  if (ids.length === 0) return noExtras.media;
  const supabase = await createSupabaseServerClient();
  const chunks = Array.from({ length: Math.ceil(ids.length / CHUNK) }, (_, i) =>
    ids.slice(i * CHUNK, (i + 1) * CHUNK),
  );
  const rows = (
    await Promise.all(
      chunks.map((chunk) =>
        supabase
          .from("blocks")
          .select("page_id, type")
          .in("page_id", chunk)
          .in("type", ["audio", "image"])
          .is("deleted_at", null),
      ),
    )
  ).flatMap(({ data }) => data ?? []);
  const of = (type: string) => [
    ...new Set(rows.filter((row) => row.type === type).map((row) => row.page_id)),
  ];
  return { audio: of("audio"), image: of("image") };
}
