import Link from "next/link";
import { Suspense } from "react";
import { esProposals } from "@/i18n/proposals";
import { reviewAiPage } from "@/server/actions/proposals";
import { countPendingProposals, getAiPageState } from "@/server/queries/proposals";

type Props = { worldId: string; worldSlug: string; sheetId?: string };

/** «🤖 Pendiente de revisión» (AI-03), en la ficha y el diario de quien conectó la IA. Llega después: la página no lo espera. */
// (mb-4: la portada de la ficha sube ese margen)
export function PendingProposals(props: Props) {
  return (
    <Suspense fallback={null}>
      <Notice {...props} />
    </Suspense>
  );
}

async function Notice({ worldId, worldSlug, sheetId }: Props) {
  const count = await countPendingProposals(worldId, sheetId);
  return count > 0 && <PendingLink worldSlug={worldSlug} count={count} />;
}

type PageProps = { worldSlug: string; pageId: string };

/** Lo mismo en una página de la wiki, para el GM, más la marca de lo que escribió la IA y nadie revisó (T10d). */
export function WikiAiMark(props: PageProps) {
  return (
    <Suspense fallback={null}>
      <Mark {...props} />
    </Suspense>
  );
}

async function Mark({ worldSlug, pageId }: PageProps) {
  const { pending, unreviewed } = await getAiPageState(pageId);
  return (
    <>
      {pending > 0 && <PendingLink worldSlug={worldSlug} count={pending} />}
      {unreviewed && (
        <form
          action={reviewAiPage}
          className="border-wiki-border bg-wiki-panel rounded-wiki flex flex-wrap items-center gap-2 border px-3 py-2 text-sm"
        >
          <input type="hidden" name="slug" value={worldSlug} />
          <input type="hidden" name="id" value={pageId} />
          <p className="min-w-0 flex-1 basis-56">
            <strong>{esProposals.mark.tag}</strong> {esProposals.mark.body}
          </p>
          <button type="submit" className="btn min-h-11">
            {esProposals.mark.done}
          </button>
        </form>
      )}
    </>
  );
}

function PendingLink({ worldSlug, count }: { worldSlug: string; count: number }) {
  return (
    <Link
      href={`/w/${worldSlug}/propuestas`}
      className="border-wiki-accent bg-wiki-panel rounded-wiki mb-4 flex min-h-11 flex-wrap items-center gap-x-2 border px-3 py-2 text-sm"
    >
      <strong>{esProposals.pendingTag}</strong> <span>{esProposals.pendingCount(count)}</span>
    </Link>
  );
}
