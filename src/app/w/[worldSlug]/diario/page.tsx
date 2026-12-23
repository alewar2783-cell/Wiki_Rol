import { NotebookIcon } from "@/components/icons/notebook";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { PendingProposals } from "@/components/agents/pending-proposals";
import { OpenJournalButton } from "@/components/journals/journal-forms";
import { es } from "@/i18n/es";
import { getWorldContext } from "@/server/queries/worlds";
import { pageHref } from "@/lib/page-path";

export const metadata: Metadata = { title: `${es.journals.myJournal} — ${es.app.name}` };

// "Mi diario" (F6.1): lleva al diario del personaje activo, o deja abrirlo la primera vez.
export default function MyJournalPage(props: PageProps<"/w/[worldSlug]/diario">) {
  return (
    <Suspense fallback={<p className="text-wiki-muted">{es.panel.loading}</p>}>
      <JournalContent params={props.params} />
    </Suspense>
  );
}

async function JournalContent({ params }: { params: Promise<{ worldSlug: string }> }) {
  const { worldSlug } = await params;
  const world = await getWorldContext(worldSlug);
  if (!world) notFound();
  const active = world.myParticipations.find((part) => part.id === world.activeParticipationId);
  if (active?.journalPageId) redirect(pageHref(world.slug, active.journalPageId));

  return (
    <div className="mx-auto flex max-w-[var(--canvas-max-width)] flex-col gap-4">
      {active && <PendingProposals worldId={world.id} worldSlug={world.slug} />}
      <h1 className="font-display text-wiki-title flex items-center gap-3 text-3xl font-bold">
        <NotebookIcon size={28} /> {es.journals.myJournal}
      </h1>
      {world.myRole === "gm" ? (
        <p className="text-wiki-muted">{es.journals.gmHint}</p>
      ) : active ? (
        <>
          <p className="text-wiki-muted">{es.journals.notOpened(active.label)}</p>
          <OpenJournalButton worldSlug={world.slug} participationId={active.id} />
        </>
      ) : (
        <p className="text-wiki-warning">{es.journals.noActive}</p>
      )}
    </div>
  );
}
