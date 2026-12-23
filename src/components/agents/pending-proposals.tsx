import Link from "next/link";
import { Suspense } from "react";
import { esProposals } from "@/i18n/proposals";
import { countPendingProposals } from "@/server/queries/proposals";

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
  if (count === 0) return null;
  return (
    <Link
      href={`/w/${worldSlug}/propuestas`}
      className="border-wiki-accent bg-wiki-panel rounded-wiki mb-4 flex min-h-11 flex-wrap items-center gap-x-2 border px-3 py-2 text-sm"
    >
      <strong>{esProposals.pendingTag}</strong> <span>{esProposals.pendingCount(count)}</span>
    </Link>
  );
}
