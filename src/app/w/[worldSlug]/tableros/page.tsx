import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CreateBoardForm } from "@/components/boards/create-board-form";
import { SquaresFourIcon } from "@/components/icons/squares-four";
import { TreeStructureIcon } from "@/components/icons/tree-structure";
import { es } from "@/i18n/es";
import { listBoards } from "@/server/queries/boards";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";

export const metadata: Metadata = { title: `${es.boards.screen.title} — ${es.app.name}` };

// Los lienzos del mundo. La base ya dejó solo los que quien mira puede ver.
export default function BoardsPage(props: PageProps<"/w/[worldSlug]/tableros">) {
  return (
    <Suspense fallback={<p className="text-wiki-muted">{es.panel.loading}</p>}>
      <BoardsContent params={props.params} />
    </Suspense>
  );
}

async function BoardsContent({ params }: { params: Promise<{ worldSlug: string }> }) {
  const { worldSlug } = await params;
  const world = await getWorldContext(worldSlug);
  if (!world) notFound();
  const viewAs = await getViewAs(world);
  const boards = await listBoards(world.id, viewAs?.id);
  const canEdit = world.myRole === "gm" && !viewAs;
  const t = es.boards.screen;

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">{t.title}</h1>
      {boards.length === 0 ? (
        <p className="text-wiki-muted">{canEdit ? t.empty : t.emptyPlayer}</p>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-2">
          {boards.map((b) => {
            const Icon = b.kind === "tree" ? TreeStructureIcon : SquaresFourIcon;
            return (
              <li key={b.id}>
                <Link
                  href={`/w/${world.slug}/tableros/${b.id}`}
                  className="border-wiki-border bg-wiki-panel rounded-wiki hover:border-wiki-accent flex h-full min-h-16 items-center gap-3 border px-3 py-2"
                >
                  <Icon size={22} className="text-wiki-muted shrink-0" aria-hidden />
                  <span className="min-w-0">
                    <span className="block font-semibold break-words">{b.name}</span>
                    <span className="text-wiki-muted block text-xs">
                      {b.kind === "tree" ? t.tree : t.canvas}
                      {b.manage?.visibility === "gm" ? ` · ${t.hidden}` : ""}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {canEdit ? <CreateBoardForm worldSlug={world.slug} /> : null}
    </div>
  );
}
