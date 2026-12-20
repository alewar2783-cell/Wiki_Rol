import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BoardScreen } from "@/components/boards/board-screen";
import { es } from "@/i18n/es";
import { viewToSurface } from "@/lib/boards/surface";
import { getBoard } from "@/server/queries/boards";
import { getWorldTree, type TreeNode } from "@/server/queries/pages";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";

export const metadata: Metadata = { title: `${es.boards.screen.title} — ${es.app.name}` };

// Un tablero. Lo que llega ya está filtrado en la base: un nodo, conexión o nombre que quien mira no
// ve no existe para el navegador. Inexistente, oculto y de otro mundo responden igual (404).
export default function BoardPage(props: PageProps<"/w/[worldSlug]/tableros/[boardId]">) {
  return (
    <Suspense fallback={<p className="text-wiki-muted">{es.panel.loading}</p>}>
      <BoardContent params={props.params} />
    </Suspense>
  );
}

const flatten = (nodes: TreeNode[]): { id: string; title: string }[] =>
  nodes.flatMap((n) => [
    ...(n.kind === "folder" ? [] : [{ id: n.id, title: n.title }]),
    ...flatten(n.children),
  ]);

async function BoardContent({
  params,
}: {
  params: Promise<{ worldSlug: string; boardId: string }>;
}) {
  const { worldSlug, boardId } = await params;
  const world = await getWorldContext(worldSlug);
  if (!world) notFound();
  const viewAs = await getViewAs(world);
  const view = await getBoard(world.id, boardId, viewAs?.id);
  if (!view) notFound();
  const canEdit = world.myRole === "gm" && !viewAs;
  const pages = canEdit ? flatten(await getWorldTree(world.id)) : [];
  const { nodes, edges } = viewToSurface(view);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-bold">{view.board.name}</h1>
        <Link href={`/w/${world.slug}/tableros`} className="text-wiki-link text-sm underline">
          {es.boards.screen.backToList}
        </Link>
      </div>
      <BoardScreen
        worldSlug={world.slug}
        board={view.board}
        initialNodes={nodes}
        initialEdges={edges}
        canEdit={canEdit}
        pages={pages}
      />
    </div>
  );
}
