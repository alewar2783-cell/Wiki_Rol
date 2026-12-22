import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PeopleScreen } from "@/components/people/people-screen";
import { es } from "@/i18n/es";
import { cardChoices } from "@/lib/panels/card-types";
import { pageHref } from "@/lib/page-path";
import { getPeople } from "@/server/queries/people";
import { getTemplates } from "@/server/queries/templates";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";

export const metadata: Metadata = { title: `${es.people.title} — ${es.app.name}` };

// Los personajes del mundo: por partida para el GM; para un jugador, los suyos y los de su mesa.
export default function PeoplePage(props: PageProps<"/w/[worldSlug]/personajes">) {
  return (
    <Suspense fallback={<p className="text-wiki-muted">{es.panel.loading}</p>}>
      <PeopleContent params={props.params} />
    </Suspense>
  );
}

async function PeopleContent({ params }: { params: Promise<{ worldSlug: string }> }) {
  const { worldSlug } = await params;
  const world = await getWorldContext(worldSlug);
  if (!world) notFound();
  const viewAs = await getViewAs(world);
  const editing = world.myRole === "gm" && !viewAs;
  const [{ groups, npcFolderId }, templates] = await Promise.all([
    getPeople(world, viewAs),
    editing ? getTemplates(world.id) : Promise.resolve([]),
  ]);
  const active = world.myParticipations.find((one) => one.id === world.activeParticipationId);
  const root = `/w/${world.slug}`;
  return (
    <PeopleScreen
      groups={groups}
      create={
        editing
          ? {
              worldId: world.id,
              worldSlug: world.slug,
              playthroughs: world.playthroughOptions,
              currentPlaythroughId: world.currentPlaythrough?.id ?? null,
              npc: npcFolderId
                ? {
                    folderId: npcFolderId,
                    templates,
                    templateId: cardChoices(templates).find((one) => one.type === "character")
                      ?.templateId,
                  }
                : null,
            }
          : null
      }
      links={
        editing
          ? [{ href: `${root}/fichas`, kind: "sheets", title: es.nav.sheets }]
          : viewAs || world.myRole === "gm"
            ? []
            : [
                {
                  href: active?.journalPageId
                    ? pageHref(world.slug, active.journalPageId)
                    : `${root}/diario`,
                  kind: "journal",
                  title: es.journals.myJournal,
                },
              ]
      }
    />
  );
}
