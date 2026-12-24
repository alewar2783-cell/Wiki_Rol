import { PageLayers } from "@/components/pages/lazy-blocks";
import type { LayerScope } from "@/components/layers/page-layers";
import { Backlinks } from "@/components/links/backlinks";
import { PagePlaythroughEvents } from "@/components/timeline/page-playthrough-events";
import { ancestorsOf } from "@/lib/panels/menu";
import { getCalendars } from "@/server/queries/calendars";
import { getPageLayers, getPageNotes } from "@/server/queries/layers";
import type { BacklinkGroup } from "@/server/queries/links";
import type { TreeNode } from "@/server/queries/pages";
import { getSheetIdsOfPages } from "@/server/queries/sheets";
import { getPageTimelineEvents } from "@/server/queries/timelines";
import { getWorldBySlug, type WorldContext } from "@/server/queries/worlds";

// Las secciones de una página que van debajo del texto. Cada una pide lo suyo y llega cuando está lista: el texto no espera
// a ninguna (T8, NFR-02). Siempre con los permisos de quien mira, «Ver como…» incluido.

type Look = { world: WorldContext; pageId: string; viewAs: string | null; asGm: boolean };

const mateOption = (p: {
  participationId: string;
  characterName: string;
  playerName: string | null;
}) => ({
  participationId: p.participationId,
  label: p.playerName ? `${p.characterName} (${p.playerName})` : p.characterName,
});

export async function BacklinksSection({
  groups,
  worldSlug,
  tree,
}: {
  groups: Promise<BacklinkGroup[]>;
  worldSlug: string;
  /** El árbol que ve quien lee: dice de qué ficha cuelga cada página. */
  tree: Promise<TreeNode[]>;
}) {
  const found = await groups;
  if (found.length === 0) return null;
  const nodes = await tree;
  const above = new Map(found.map(({ pageId }) => [pageId, ancestorsOf(nodes, pageId)]));
  const sheetIds = await getSheetIdsOfPages([
    ...new Set([...above.values()].flat().map((node) => node.id)),
  ]);
  const sheets = new Map(
    found.flatMap(({ pageId }) => {
      const page = above.get(pageId)?.findLast((node) => sheetIds.has(node.id));
      const sheetId = page && sheetIds.get(page.id);
      return page && sheetId ? [[pageId, { id: sheetId, title: page.title }] as const] : [];
    }),
  );
  return <Backlinks groups={found} worldSlug={worldSlug} sheets={sheets} />;
}

/** «En tu partida…» (F11c): no dibuja nada si no hay eventos. */
export async function EventsSection({ world, pageId, viewAs, asGm }: Look) {
  const events = await getPageTimelineEvents(pageId, viewAs);
  if (!events) return null;
  // Para formatear las fechas con el calendario de cada línea
  const calendars = events.length > 0 ? await getCalendars(world.id, viewAs ?? undefined) : [];
  return (
    <PagePlaythroughEvents
      worldSlug={world.slug}
      events={events}
      calendars={calendars ?? []}
      asGm={asGm}
    />
  );
}

/** Capas del NPC (campaña / partida) y notas de jugadores. */
export async function LayersSection({
  world,
  pageId,
  viewAs,
  asGm,
  current,
}: Look & { current: { campaignId: string; playthroughId: string } | null }) {
  const isGm = world.myRole === "gm";
  const playing = !isGm && !viewAs && !!world.activeParticipationId;
  const [layers, notes, roster] = await Promise.all([
    getPageLayers(world.id, pageId, viewAs ?? undefined),
    getPageNotes(world.id, pageId, viewAs ?? undefined),
    asGm || playing ? getWorldBySlug(world.slug) : Promise.resolve(null),
  ]);
  if (!layers || !notes) return null;
  const scopes: LayerScope[] | null =
    asGm && roster
      ? roster.campaigns.flatMap((campaign) => [
          {
            scope: "campaign" as const,
            id: campaign.id,
            name: campaign.name,
            participants: campaign.playthroughs.flatMap((pt) => pt.participants).map(mateOption),
          },
          ...campaign.playthroughs.map((pt) => ({
            scope: "playthrough" as const,
            id: pt.id,
            name: pt.name,
            participants: pt.participants.map(mateOption),
          })),
        ])
      : null;
  const mine =
    playing && roster
      ? roster.campaigns
          .flatMap((campaign) => campaign.playthroughs)
          .find((pt) =>
            pt.participants.some((p) => p.participationId === world.activeParticipationId),
          )
      : undefined;
  return (
    <PageLayers
      worldSlug={world.slug}
      pageId={pageId}
      layers={layers}
      notes={notes}
      scopes={scopes}
      isGm={isGm && !viewAs}
      table={
        mine
          ? {
              playthroughId: mine.id,
              mates: mine.participants
                .filter((p) => p.participationId !== world.activeParticipationId)
                .map(mateOption),
            }
          : null
      }
      current={current}
    />
  );
}
