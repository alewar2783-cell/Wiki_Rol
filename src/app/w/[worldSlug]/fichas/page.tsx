import { ClipboardTextIcon } from "@/components/icons/clipboard-text";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PlaythroughMinis } from "@/components/character-sheet/minis/playthrough-minis";
import { SheetsTable } from "@/components/character-sheet/sheets-table";
import { es } from "@/i18n/es";
import {
  getMiniTemplates,
  getParticipationsByPlaythrough,
  getPlaythroughMinis,
} from "@/server/queries/minis";
import { getWorldSheets } from "@/server/queries/sheets";
import { playthroughInScope } from "@/lib/scope/playthrough-scope";
import { getPlaythroughScope } from "@/server/queries/playthrough-scope";
import { getViewAs } from "@/server/queries/view-as";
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
  // Filtro de vista por partida: solo la partida en curso, salvo en «Todas las partidas»
  const scope = await getPlaythroughScope(world, await getViewAs(world));
  const playthroughs = (await getWorldSheets(world.id)).filter((one) =>
    playthroughInScope(scope, one.playthroughId),
  );
  const [templates, participations, minis] = await Promise.all([
    getMiniTemplates(world.id),
    getParticipationsByPlaythrough(world.id),
    Promise.all(playthroughs.map((one) => getPlaythroughMinis(one.playthroughId))),
  ]);
  const extras = Object.fromEntries(
    playthroughs.map((one, index) => [
      one.playthroughId,
      <PlaythroughMinis
        key={one.playthroughId}
        worldSlug={world.slug}
        playthroughId={one.playthroughId}
        cards={minis[index] ?? []}
        templates={templates}
        participations={participations[one.playthroughId] ?? []}
      />,
    ]),
  );
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-4">
      <h1 className="font-display text-wiki-title flex items-center gap-3 text-3xl font-bold">
        <ClipboardTextIcon size={28} aria-hidden /> {es.nav.sheets}
      </h1>
      <SheetsTable worldSlug={world.slug} playthroughs={playthroughs} extras={extras} />
      <Link href={`/w/${world.slug}/ajustes`} className="text-wiki-link text-sm hover:underline">
        {es.sheets.list.templatesLink}
      </Link>
    </div>
  );
}
