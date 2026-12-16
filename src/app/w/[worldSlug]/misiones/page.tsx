import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { QuestDiary } from "@/components/quests/quest-diary";
import { QuestsScreen } from "@/components/quests/quests-screen";
import { es } from "@/i18n/es";
import { questsView } from "@/lib/quests/rules";
import { getCalendars } from "@/server/queries/calendars";
import { getExpansions } from "@/server/queries/expansions";
import {
  getQuestCampaigns,
  getQuestDiary,
  getQuestLibrary,
  getParticipationPlaythrough,
  getQuestPageTitles,
} from "@/server/queries/quests";
import { getJournalEntries } from "@/server/queries/journals";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";

const text = es.quests.screen;

export const metadata: Metadata = { title: `${text.title} — ${es.app.name}` };

// Las misiones del mundo (F11d). El GM arma la biblioteca de cada campaña y lleva el estado de cada partida; los
// jugadores (y el GM «viendo como») no editan nada.
export default function QuestsPage(props: PageProps<"/w/[worldSlug]/misiones">) {
  return (
    <Suspense fallback={<p className="text-wiki-muted">{es.panel.loading}</p>}>
      <QuestsContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function QuestsContent({
  params,
  searchParams,
}: {
  params: Promise<{ worldSlug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ worldSlug }, query] = await Promise.all([params, searchParams]);
  const world = await getWorldContext(worldSlug);
  if (!world) notFound();
  const viewAs = await getViewAs(world);

  const heading = <h1 className="text-2xl font-bold">{text.title}</h1>;
  const shell = (children: React.ReactNode) => (
    <div className="mx-auto flex w-full max-w-[var(--canvas-max-width)] min-w-0 flex-col gap-4">
      {heading}
      {children}
    </div>
  );
  if (questsView(world.myRole, Boolean(viewAs)) === "diary") {
    // el diario de quien mira (o del jugador al que ve el GM): nunca la biblioteca
    const diary = await getQuestDiary(world.id, viewAs?.id);
    if (!diary) {
      return shell(
        <p role="alert" className="text-wiki-danger text-sm">
          {es.quests.diary.loadError}
        </p>,
      );
    }
    // como en la línea de tiempo: pide un jugador con personaje elegido (el GM «viendo como», no)
    const active =
      world.myRole !== "gm" && !viewAs && world.activeParticipationId
        ? world.activeParticipationId
        : null;
    const [journalEntries, activePlaythroughId] = active
      ? await Promise.all([getJournalEntries(active), getParticipationPlaythrough(active)])
      : [undefined, null];
    return shell(
      <QuestDiary
        worldSlug={world.slug}
        playthroughs={diary}
        journalEntries={journalEntries}
        activePlaythroughId={activePlaythroughId}
      />,
    );
  }

  const campaigns = await getQuestCampaigns(world.id);
  if (!campaigns) {
    return shell(
      <p role="alert" className="text-wiki-danger text-sm">
        {text.loadError}
      </p>,
    );
  }
  const wanted = campaigns.find((one) => one.id === query.campana) ?? campaigns[0];
  // la dirección siempre dice qué campaña se ve
  if (wanted && query.campana !== wanted.id)
    redirect(`/w/${world.slug}/misiones?campana=${wanted.id}`);

  const [library, calendars, expansions] = wanted
    ? await Promise.all([
        getQuestLibrary(world.id, wanted.id),
        getCalendars(world.id),
        getExpansions(world.id),
      ])
    : [null, null, []];
  const pageIds = [
    ...new Set((library?.quests ?? []).flatMap((one) => (one.pageId ? [one.pageId] : []))),
  ];
  const pageTitles = pageIds.length > 0 ? await getQuestPageTitles(world.id, pageIds) : {};

  return shell(
    <QuestsScreen
      worldSlug={world.slug}
      campaigns={campaigns}
      campaignId={wanted?.id ?? null}
      library={library}
      pageTitles={pageTitles}
      // el calendario predeterminado va primero
      calendar={calendars?.[0] ?? null}
      expansions={expansions}
    />,
  );
}
