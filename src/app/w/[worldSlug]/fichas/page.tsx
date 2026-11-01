import { ClipboardList } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SheetsTable } from "@/components/character-sheet/sheets-table";
import { es } from "@/i18n/es";
import { getWorldSheets } from "@/server/queries/sheets";
import { getWorldContext } from "@/server/queries/worlds";

export const metadata: Metadata = { title: `${es.nav.sheets} — ${es.app.name}` };

// Todas las fichas del mundo, por partida. Solo para el GM.
export default function SheetsPage(props: PageProps<"/w/[worldSlug]/fichas">) {
  return (
    <Suspense fallback={<p className="text-wiki-muted">{es.panel.loading}</p>}>
      <SheetsContent params={props.params} />
    </Suspense>
  );
}

async function SheetsContent({ params }: { params: Promise<{ worldSlug: string }> }) {
  const { worldSlug } = await params;
  const world = await getWorldContext(worldSlug);
  if (!world || world.myRole !== "gm") notFound();
  const playthroughs = await getWorldSheets(world.id);
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-4">
      <h1 className="font-display text-wiki-accent flex items-center gap-3 text-3xl font-bold">
        <ClipboardList size={28} aria-hidden /> {es.nav.sheets}
      </h1>
      <SheetsTable worldSlug={world.slug} playthroughs={playthroughs} />
      <Link href={`/w/${world.slug}/ajustes`} className="text-wiki-link text-sm hover:underline">
        {es.sheets.list.templatesLink}
      </Link>
    </div>
  );
}
