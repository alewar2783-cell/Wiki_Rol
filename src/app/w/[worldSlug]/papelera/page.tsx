import { ArrowCounterClockwiseIcon } from "@/components/icons/arrow-counter-clockwise";
import { BookBookmarkIcon } from "@/components/icons/book-bookmark";
import { FileTextIcon } from "@/components/icons/file-text";
import { FolderIcon } from "@/components/icons/folder";
import { SwordIcon } from "@/components/icons/sword";
import { TrashIcon } from "@/components/icons/trash";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ConfirmButton } from "@/components/pages/confirm-button";
import { es } from "@/i18n/es";
import { emptyTrash, purgePage, restorePage } from "@/server/actions/pages";
import {
  purgeCampaign,
  purgePlaythrough,
  restoreCampaign,
  restorePlaythrough,
} from "@/server/actions/trash";
import { getTrash } from "@/server/queries/pages";
import { getTrashedScopes } from "@/server/queries/trash";
import { getWorldContext } from "@/server/queries/worlds";

export const metadata: Metadata = { title: `${es.pages.trashTitle} — ${es.app.name}` };

const dateFormat = new Intl.DateTimeFormat("es", { dateStyle: "long" });

// Papelera del mundo (TREE-05, ROLL-02). Solo el GM (F-11).
export default function TrashPage(props: PageProps<"/w/[worldSlug]/papelera">) {
  return (
    <Suspense fallback={<p className="text-wiki-muted">{es.panel.loading}</p>}>
      <TrashContent params={props.params} />
    </Suspense>
  );
}

async function TrashContent({ params }: { params: Promise<{ worldSlug: string }> }) {
  const { worldSlug } = await params;
  const world = await getWorldContext(worldSlug);
  if (!world || world.myRole !== "gm") notFound();
  const [items, scopes] = await Promise.all([getTrash(world.id), getTrashedScopes(world.id)]);

  return (
    <div className="mx-auto flex max-w-[var(--canvas-max-width)] flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-wiki-accent flex items-center gap-3 text-3xl font-bold">
          <TrashIcon size={28} /> {es.pages.trashTitle}
        </h1>
        <p className="text-wiki-muted text-sm">{es.pages.trashIntro}</p>
      </header>

      {/* FP.3: campañas y partidas (vuelven con todo lo suyo) */}
      {scopes.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="font-bold">{es.trash.scopesTitle}</h2>
          <ul className="border-wiki-border bg-wiki-panel rounded-wiki divide-wiki-border divide-y border">
            {scopes.map((scope) => (
              <li key={scope.id} className="flex flex-wrap items-center gap-3 p-3">
                {scope.kind === "campaign" ? (
                  <BookBookmarkIcon size={16} className="text-wiki-accent shrink-0" />
                ) : (
                  <SwordIcon size={16} className="text-wiki-accent shrink-0" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">{scope.name}</p>
                  <p className="text-wiki-muted text-xs">
                    {scope.kind === "campaign"
                      ? es.trash.campaign
                      : `${es.trash.playthrough} · ${scope.campaignName ?? ""}`}
                    {` · ${es.pages.trashPurgeOn} ${dateFormat.format(new Date(scope.purgeAt))}`}
                  </p>
                </div>
                <form action={scope.kind === "campaign" ? restoreCampaign : restorePlaythrough}>
                  <input type="hidden" name="id" value={scope.id} />
                  <button
                    type="submit"
                    className="border-wiki-accent text-wiki-accent rounded-wiki flex items-center gap-1 border px-2 py-1 text-xs font-bold"
                  >
                    <ArrowCounterClockwiseIcon size={12} /> {es.pages.restore}
                  </button>
                </form>
                <form action={scope.kind === "campaign" ? purgeCampaign : purgePlaythrough}>
                  <input type="hidden" name="id" value={scope.id} />
                  <ConfirmButton
                    message={es.trash.confirmPurgeAll}
                    className="text-wiki-danger text-xs hover:underline"
                  >
                    {es.pages.purge}
                  </ConfirmButton>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}

      {items.length === 0 ? (
        <p className="border-wiki-border text-wiki-muted rounded-wiki border border-dashed p-6 text-center text-sm">
          {es.pages.trashEmpty}
        </p>
      ) : (
        <>
          <ul className="border-wiki-border bg-wiki-panel rounded-wiki divide-wiki-border divide-y border">
            {items.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center gap-3 p-3">
                {item.kind === "folder" ? (
                  <FolderIcon size={16} className="text-wiki-accent shrink-0" />
                ) : (
                  <FileTextIcon size={16} className="text-wiki-muted shrink-0" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">{item.title}</p>
                  <p className="text-wiki-muted text-xs">
                    {item.innerCount > 0 && `${es.pages.trashInner(item.innerCount)} · `}
                    {es.pages.trashPurgeOn} {dateFormat.format(new Date(item.purgeAt))}
                  </p>
                </div>
                <form action={restorePage}>
                  <input type="hidden" name="pageId" value={item.id} />
                  <input type="hidden" name="worldSlug" value={world.slug} />
                  <button
                    type="submit"
                    className="border-wiki-accent text-wiki-accent rounded-wiki flex items-center gap-1 border px-2 py-1 text-xs font-bold"
                  >
                    <ArrowCounterClockwiseIcon size={12} /> {es.pages.restore}
                  </button>
                </form>
                <form action={purgePage}>
                  <input type="hidden" name="pageId" value={item.id} />
                  <ConfirmButton
                    message={es.pages.confirmPurge}
                    className="text-wiki-danger text-xs hover:underline"
                  >
                    {es.pages.purge}
                  </ConfirmButton>
                </form>
              </li>
            ))}
          </ul>
          <form action={emptyTrash} className="self-end">
            <input type="hidden" name="worldId" value={world.id} />
            <ConfirmButton
              message={es.pages.confirmEmpty}
              className="text-wiki-danger flex items-center gap-1 text-sm font-bold hover:underline"
            >
              <TrashIcon size={14} /> {es.pages.emptyTrash}
            </ConfirmButton>
          </form>
        </>
      )}
    </div>
  );
}
