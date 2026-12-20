import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CreateBoardForm } from "@/components/boards/create-board-form";
import { es } from "@/i18n/es";
import { listBoards } from "@/server/queries/boards";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";

export const metadata: Metadata = { title: `${es.boards.screen.title} — ${es.app.name}` };

// Lista de tableros del mundo. La base ya dejó solo los que quien mira puede ver.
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
        <ul className="flex flex-col gap-1">
          {boards.map((b) => (
            <li key={b.id}>
              <Link
                href={`/w/${world.slug}/tableros/${b.id}`}
                className="hover:bg-wiki-hover flex min-h-11 items-center justify-between gap-3 rounded px-2"
              >
                <span>{b.name}</span>
                <span className="text-wiki-muted text-xs">
                  {b.kind === "tree" ? t.tree : t.canvas}
                  {b.manage?.visibility === "gm" ? ` · ${t.hidden}` : ""}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {canEdit ? <CreateBoardForm worldSlug={world.slug} /> : null}
    </div>
  );
}
