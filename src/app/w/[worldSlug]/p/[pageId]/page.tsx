import { ArrowsLeftRightIcon } from "@/components/icons/arrows-left-right";
import { ClockCounterClockwiseIcon } from "@/components/icons/clock-counter-clockwise";
import { LayoutIcon } from "@/components/icons/layout";
import { PencilSimpleIcon } from "@/components/icons/pencil-simple";
import { PuzzlePieceIcon } from "@/components/icons/puzzle-piece";
import { TagIcon } from "@/components/icons/tag";
import { FileTextIcon } from "@/components/icons/file-text";
import { FlagIcon } from "@/components/icons/flag";
import { FolderIcon } from "@/components/icons/folder";
import { IdentificationCardIcon } from "@/components/icons/identification-card";
import { NotebookIcon } from "@/components/icons/notebook";
import { WarningIcon } from "@/components/icons/warning";
import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CollectionView } from "@/components/collections/collection-view";
import { CollectionToggle } from "@/components/collections/collection-toggle";
import { BlockEditor } from "@/components/editor/block-editor";
import { BlockView } from "@/components/editor/block-view";
import { SectionControls } from "@/components/journals/journal-forms";
import { JournalNotebook } from "@/components/journals/journal-notebook";
import { LiveSheet } from "@/components/sheet/live-sheet";
import { RequestInfo } from "@/components/requests/request-info";
import {
  getJournalCompanions,
  getJournalEntries,
  getJournalPageInfo,
  getSectionSharedWith,
} from "@/server/queries/journals";
import { PageHistoryPanel } from "@/components/history/page-history";
import { InfoboxEditor } from "@/components/infobox/infobox-editor";
import { Backlinks } from "@/components/links/backlinks";
import { PageLayers, type LayerScope } from "@/components/layers/page-layers";
import { getPageLayers, getPageNotes } from "@/server/queries/layers";
import { InfoboxView } from "@/components/infobox/infobox-view";
import { AliasesForm } from "@/components/pages/aliases-form";
import { CreatePageForm } from "@/components/pages/create-page-form";
import { FolderContents } from "@/components/pages/folder-contents";
import { DrawerMore, DrawerRow } from "@/components/pages/gm-tools";
import { MovePageForm } from "@/components/pages/move-page-form";
import { PageRelated } from "@/components/pages/page-related";
import { RenamePageForm } from "@/components/pages/rename-page-form";
import { TrashPageButton } from "@/components/pages/trash-page-button";
import { setPageKind } from "@/server/actions/pages";
import { PageCapsule, PageIconButton } from "@/components/pages/page-header-tools";
import { PageIconView } from "@/components/pages/page-icon-view";
import { moveTargets } from "@/lib/tree-move";
import { AddToTimeline } from "@/components/timeline/add-from-page";
import { PagePlaythroughEvents } from "@/components/timeline/page-playthrough-events";
import { getPageTimelineEvents } from "@/server/queries/timelines";
import { ExpansionBadge, ExpansionSelect } from "@/components/expansions/expansion-select";
import { ScopeSelect } from "@/components/pages/scope-select";
import { DefaultTemplateSelect } from "@/components/templates/default-template-select";
import { DraftBar } from "@/components/templates/draft-bar";
import { SaveAsTemplate } from "@/components/templates/save-as-template";
import { es } from "@/i18n/es";
import {
  getAudienceOptions,
  getPageAliases,
  getPageView,
  getWorldTree,
  resolvePageSegment,
  type TreeNode,
} from "@/server/queries/pages";
import { getCalendars } from "@/server/queries/calendars";
import { getImageUrls, imageAssetIds } from "@/server/queries/assets";
import { getEditedSources } from "@/server/queries/edited-assets";
import { flattenBlocks, getLockedVariables, getPageBlocks } from "@/server/queries/blocks";
import { pageVariables } from "@/lib/sheet/sheet";
import { getSheetIdOfPage } from "@/server/queries/sheets";
import { collectionAssetIds, getCollection } from "@/server/queries/collections";
import { listDungeons } from "@/server/queries/dungeons";
import { getMapList } from "@/server/queries/maps";
import { getPageBacklinks } from "@/server/queries/links";
import { getPageInfobox, infoboxAssetIds } from "@/server/queries/infobox";
import { getPageHistory } from "@/server/queries/save-points";
import { getDefaultTemplateId, getTemplateDraft, getTemplates } from "@/server/queries/templates";
import { getExpansions, getPageBadges } from "@/server/queries/expansions";
import { createSupabaseServerClient } from "@/server/supabase";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldBySlug, getWorldContext } from "@/server/queries/worlds";
import { pageAddressHref, pageHref } from "@/lib/page-path";
import { pageCount } from "@/lib/wiki/sections";
import { getPageDates, getPageImages } from "@/server/queries/wiki-sections";
import { hasPageIcon } from "@/lib/theme/page-icon";
import { sheetPath } from "@/lib/sheet-path";
import { OfflineVisit } from "@/components/offline/offline-visit";
import { CanonicalPagePath } from "@/components/pages/canonical-page-path";
import { PageAddress } from "@/components/addresses/page-address";
import { getPageAddress } from "@/server/queries/addresses";
import { PageModeButton, PageModeProvider, PageModeSwitch } from "@/components/pages/page-mode";
import {
  isBlankPage,
  latestDate,
  NEW_PAGE_COOKIE,
  startsInEdit,
  timeAgo,
  visibleCrumbs,
} from "@/lib/page-mode";
import { isSessionSummary } from "@/server/queries/sessions";

const emptyAudiences = { campaigns: [], playthroughs: [], characters: [], participations: [] };
const noHistory = { hasUnsaved: false, points: [] };
/** A partir de cuántos bloques una página es "grande" y borrarla pide escribir su nombre (ROLL-03). */
const PROTECTED_BLOCKS = 15;

function countBlocks(nodes: { children: unknown[] }[]): number {
  return nodes.reduce(
    (total, node) => total + 1 + countBlocks(node.children as { children: unknown[] }[]),
    0,
  );
}

export const metadata: Metadata = { title: es.app.name };

// Una página de la wiki. El marco (barra y árbol) lo pone el layout del mundo.
export default function WikiPage(props: PageProps<"/w/[worldSlug]/p/[pageId]">) {
  return (
    <Suspense fallback={<p className="text-wiki-muted">{es.panel.loading}</p>}>
      <PageContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

function findNode(nodes: TreeNode[], id: string): TreeNode | undefined {
  for (const node of nodes) {
    if (node.id === id) return node;
    const found = findNode(node.children, id);
    if (found) return found;
  }
  return undefined;
}

/** De qué expansión es cada columna de una colección (solo lo pide el GM). */
async function getColumnExpansions(collectionId: string): Promise<Record<string, string>> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("property_definitions")
    .select("id, expansion_id")
    .eq("collection_id", collectionId)
    .not("expansion_id", "is", null);
  return Object.fromEntries((data ?? []).map((row) => [row.id, row.expansion_id as string]));
}

/** Las colecciones del mundo (sus carpetas), para restringir una relación. */
function collectionsOf(nodes: TreeNode[]): { id: string; title: string }[] {
  return nodes.flatMap((node) => [
    ...(node.ownCollectionId ? [{ id: node.ownCollectionId, title: node.title }] : []),
    ...collectionsOf(node.children),
  ]);
}

/** Un parámetro de la dirección como texto (o null). */
function param(value: string | string[] | undefined): string | null {
  return typeof value === "string" ? value : null;
}

const mateOption = (p: {
  participationId: string;
  characterName: string;
  playerName: string | null;
}) => ({
  participationId: p.participationId,
  label: p.playerName ? `${p.characterName} (${p.playerName})` : p.characterName,
});

async function PageContent({
  params,
  searchParams,
}: {
  params: Promise<{ worldSlug: string; pageId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ worldSlug, pageId: segment }, query] = await Promise.all([params, searchParams]);
  // La dirección trae el título legible y el id corto (o el id completo, en enlaces viejos)
  const pageId = await resolvePageSegment(worldSlug, segment);
  // No es el código de una página que se vea: puede ser un título (/p/la-cueva)
  if (!pageId) return <PageAddress worldSlug={worldSlug} scope={null} title={segment} />;
  const [world, ownPage] = await Promise.all([getWorldContext(worldSlug), getPageView(pageId)]);
  // No existe, no es de este mundo o no se puede ver: misma respuesta (F-20).
  // La página de un objeto solo se abre desde el objeto.
  if (!world || !ownPage || ownPage.worldId !== world.id || ownPage.kind === "ability") notFound();

  const isGm = world.myRole === "gm";
  // "Ver como…" (ROLE-08): todo se pide como ese personaje y se muestra como a un jugador
  const viewAs = await getViewAs(world);
  const editing = isGm && !viewAs;
  // El borrador de una plantilla es una página interna, como la de un objeto: solo lo abre el GM editando
  const draft = editing && ownPage.kind === "item" ? await getTemplateDraft(ownPage.id) : null;
  if (ownPage.kind === "item" && !draft) notFound();
  const page = viewAs ? await getPageView(pageId, viewAs.id) : ownPage;
  if (!page) {
    return (
      <p className="border-wiki-border text-wiki-muted rounded-wiki mx-auto max-w-[var(--canvas-max-width)] border border-dashed p-6 text-center">
        {es.viewAs.notVisible(viewAs?.label ?? "")}
      </p>
    );
  }

  const isPage = page.kind === "page" || !!draft;
  // F6.1/FP.5: un cuaderno o una de sus secciones. Si es MÍO (un jugador), escribo en él
  const journal = await getJournalPageInfo(page.id);
  const myJournal = journal?.mine && !isGm && !viewAs ? journal : null;
  const writingEntry = myJournal?.kind === "page";
  // F6.3: un jugador (con personaje activo) pide información sobre una página que ve. No en
  // un diario (lo escribe un jugador, no el GM) ni en "Ver como…"
  const canRequest = !isGm && !viewAs && !journal && !!world.activeParticipationId;
  // F6.5: desde un "???" se puede pedir también en su propio diario
  const canAskUnknown = !isGm && !viewAs && !!world.activeParticipationId;
  const [
    tree,
    audienceOptions,
    blocks,
    infobox,
    history,
    aliases,
    backlinks,
    journalEntries,
    sectionSharing,
    playthroughEvents,
    address,
  ] = await Promise.all([
    getWorldTree(world.id, viewAs?.id),
    editing ? getAudienceOptions(world.id) : Promise.resolve(null),
    isPage ? getPageBlocks(page.id, viewAs?.id) : Promise.resolve([]),
    isPage ? getPageInfobox(page.id, viewAs?.id) : Promise.resolve({ images: [], properties: [] }),
    editing && isPage ? getPageHistory(page.id) : Promise.resolve(noHistory),
    editing ? getPageAliases(page.id) : Promise.resolve([]),
    getPageBacklinks(page.id, viewAs?.id),
    canAskUnknown && world.activeParticipationId
      ? getJournalEntries(world.activeParticipationId)
      : Promise.resolve([]),
    // FP.5: en una sección mía, con quién la comparto (y con quién podría)
    writingEntry && myJournal
      ? Promise.all([
          getSectionSharedWith(page.id),
          getJournalCompanions(myJournal.participationId),
        ])
      : Promise.resolve(null),
    // F11c: «En tu partida…», solo en una página normal (no en un diario), en paralelo con lo demás
    !journal && page.kind === "page"
      ? getPageTimelineEvents(page.id, viewAs?.id)
      : Promise.resolve(null),
    // Lo que muestra la barra: «la-cueva» o «los-lobos/la-cueva»
    getPageAddress(page.id),
  ]);
  const hasPlaythroughEvents = (playthroughEvents?.length ?? 0) > 0;
  // Capas del NPC (campaña / partida) y notas de jugadores: solo en una página normal
  const showLayers = !journal && page.kind === "page";
  const [pageLayers, pageNotes] = showLayers
    ? await Promise.all([
        getPageLayers(world.id, page.id, viewAs?.id),
        getPageNotes(world.id, page.id, viewAs?.id),
      ])
    : [null, null];
  const needsRoster =
    showLayers && (editing || (!isGm && !viewAs && !!world.activeParticipationId));
  const roster = needsRoster ? await getWorldBySlug(world.slug) : null;
  const layerScopes: LayerScope[] | null =
    editing && roster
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
  const myPlaythrough =
    !isGm && !viewAs && world.activeParticipationId && roster
      ? roster.campaigns
          .flatMap((campaign) => campaign.playthroughs)
          .find((pt) =>
            pt.participants.some((p) => p.participationId === world.activeParticipationId),
          )
      : undefined;
  const noteTable = myPlaythrough
    ? {
        playthroughId: myPlaythrough.id,
        mates: myPlaythrough.participants
          .filter((p) => p.participationId !== world.activeParticipationId)
          .map(mateOption),
      }
    : null;
  // La partida que se juega ahora (la en curso del GM o la del personaje activo): sus capas y notas van desplegadas
  const currentPlaythroughId = isGm
    ? world.currentPlaythrough?.id
    : world.myParticipations.find((p) => p.id === world.activeParticipationId)?.playthroughId;
  const currentPlaythrough = viewAs
    ? undefined
    : world.selectorPlaythroughs.find((pt) => pt.id === currentPlaythroughId);
  // Variables de las fórmulas de la ficha (F5.2): lo que el usuario ve, y 🔒 en lo que la base
  // dice que existe pero está oculto para él (el GM editando lo ve todo)
  const flatBlocks = flattenBlocks(blocks);
  const sheetProperties = infobox.properties.map(({ key, type, value }) => ({ key, type, value }));
  const usesFormulas = flatBlocks.some((block) => ["formula", "progress"].includes(block.type));
  // F5.5: es la ficha de partida de quien mira (un jugador, sin "Ver como…"): puede usarla
  const usable =
    !isGm && world.myParticipations.some((participation) => participation.sheetPageId === page.id);
  const hasSheetBlocks = flatBlocks.some((block) =>
    ["counter", "progress", "status_list"].includes(block.type),
  );
  // URLs firmadas de las imágenes, pedidas con la sesión del usuario (PERMISSIONS §6)
  const [images, locked, editedSources] = await Promise.all([
    getImageUrls([...imageAssetIds(blocks), ...infoboxAssetIds(infobox)]),
    !editing && !writingEntry && usesFormulas
      ? getLockedVariables(page.id, viewAs?.id)
      : Promise.resolve([]),
    // F9a: cuáles de las imágenes del bloque salieron del editor (solo el GM que edita; para «Volver a la original»)
    editing ? getEditedSources(imageAssetIds(blocks)) : Promise.resolve({}),
  ]);
  const sheetId = await getSheetIdOfPage(page.id);
  const node = findNode(tree, page.id);
  // Una carpeta que es colección muestra su tabla; sus entradas no se listan como subpáginas
  const collectionId = node?.ownCollectionId ?? null;
  const collection = collectionId ? await getCollection(collectionId, viewAs?.id) : null;
  const [
    collectionImages,
    templates,
    defaultTemplateId,
    badges,
    expansions,
    columnExpansions,
    mapOptions,
    dungeonOptions,
    calendars,
    eventCalendars,
  ] = await Promise.all([
    collection ? getImageUrls(collectionAssetIds(collection)) : Promise.resolve({}),
    editing ? getTemplates(world.id) : Promise.resolve([]),
    editing && collectionId ? getDefaultTemplateId(collectionId) : Promise.resolve(null),
    getPageBadges(page.id, viewAs?.id),
    editing ? getExpansions(world.id) : Promise.resolve([]),
    editing && collectionId ? getColumnExpansions(collectionId) : Promise.resolve({}),
    // Solo el GM que edita recibe la lista de mapas (para el bloque «Mapa»): un jugador no la pide
    editing && isPage ? getMapList(world.id) : Promise.resolve([]),
    // Y lo mismo con las mazmorras (bloque «Mazmorra»: solo el GM las lee)
    editing && isPage ? listDungeons(world.id) : Promise.resolve([]),
    // Para las propiedades y columnas «Fecha» (comparte la lectura con la Infobox)
    editing && (isPage || collection) ? getCalendars(world.id, undefined) : Promise.resolve([]),
    // Para formatear las fechas de «En tu partida…» con el calendario de cada línea
    hasPlaythroughEvents ? getCalendars(world.id, viewAs?.id) : Promise.resolve([]),
  ]);
  const expansion = badges.expansion;
  const children = (node?.children ?? []).filter(
    (child) => !collectionId || child.collectionId !== collectionId,
  );
  const pageIcon = hasPageIcon(page.icon) ? (
    <span className="text-wiki-decor grid shrink-0 place-items-center text-[28px] leading-none">
      <PageIconView icon={page.icon} worldSlug={world.slug} size="36px" />
    </span>
  ) : journal ? (
    <NotebookIcon size={28} className="text-wiki-decor shrink-0" />
  ) : page.kind === "folder" ? (
    <FolderIcon size={28} className="text-wiki-decor shrink-0" />
  ) : (
    <FileTextIcon size={28} className="text-wiki-muted shrink-0" />
  );
  const childIds = journal ? [] : children.map((child) => child.id);
  const [childImages, childDates, ownDates, sessionSummary, cookieStore] = await Promise.all([
    getPageImages(childIds, viewAs?.id),
    editing ? getPageDates(childIds) : Promise.resolve<Record<string, string>>({}),
    editing ? getPageDates([page.id]) : Promise.resolve<Record<string, string>>({}),
    editing && isPage ? isSessionSummary(page.id) : Promise.resolve(false),
    cookies(),
  ]);
  // Quien no es el GM solo cuenta lo que ve: la fecha de la página diría que cambió algo oculto
  const editedAt = latestDate([ownDates[page.id], ...flatBlocks.map((block) => block.updatedAt)]);
  const hasInfobox = infobox.images.length > 0 || infobox.properties.length > 0;
  const initialEditing =
    editing &&
    isPage &&
    startsInEdit({
      blank: isBlankPage(blocks, infobox),
      justCreated: cookieStore.get(NEW_PAGE_COOKIE)?.value === page.id,
      draft: !!draft,
      sessionSummary,
    });
  const isFolder = page.kind === "folder";
  const pageType = draft
    ? es.pageTemplates.draftType
    : journal
      ? es.pageHeader.journal
      : es.folderContents.kinds[collectionId ? "collection" : isFolder ? "folder" : "page"];
  const scopeName =
    badges.scope &&
    (badges.scope.kind === "campaign"
      ? es.scope.campaign(badges.scope.name)
      : es.scope.playthrough(badges.scope.name));
  const parentCrumb = page.breadcrumbs.at(-1);
  const crumbs = visibleCrumbs(page.breadcrumbs);
  const readView = (
    <>
      {usable && hasSheetBlocks && (
        <p className="text-wiki-muted mb-2 text-xs">{es.playerSheets.youCanUse}</p>
      )}
      <BlockView
        blocks={blocks}
        images={images}
        worldSlug={world.slug}
        variables={pageVariables(flatBlocks, sheetProperties, locked)}
        usable={usable}
        askable={canRequest}
      />
      {/* Los valores de la ficha llegan al instante (SHEET-08) */}
      {sheetId && (
        <Link
          href={sheetPath(world.slug, sheetId)}
          className="text-wiki-link flex items-center gap-1 text-sm hover:underline"
        >
          <IdentificationCardIcon size={14} aria-hidden /> {es.sheets.open}
        </Link>
      )}
      {hasSheetBlocks && <LiveSheet pageId={page.id} />}
    </>
  );
  const infoboxView = hasInfobox ? (
    <div data-infobox-column className="pane-lg:col-start-2 pane-lg:row-start-1">
      <InfoboxView title={page.title} infobox={infobox} images={images} worldSlug={world.slug} />
    </div>
  ) : null;
  // Tras restaurar una versión, el editor empieza de cero con lo que trae el servidor
  const lastRestore = history.points.find((point) => point.kind === "restore")?.id ?? "";

  // La que muestra la barra: la linda, o la de código si no tiene. La copia sin internet se busca por esta misma.
  const href = address
    ? pageAddressHref(world.slug, address)
    : pageHref(world.slug, page.id, page.title);

  const article = (
    <article
      data-page-id={page.id}
      className={`mx-auto flex min-h-full flex-col gap-6 ${
        collection
          ? "max-w-[calc(var(--canvas-max-width)+20rem)]"
          : isPage
            ? "max-w-[var(--canvas-max-width)] has-[[data-infobox-column]]:max-w-[calc(var(--canvas-max-width)+20rem)]"
            : "max-w-[var(--canvas-max-width)]"
      }`}
    >
      <CanonicalPagePath href={href} />
      {/* T4: solo páginas de la wiki y nunca al GM ni con «Ver como…»; el servidor vuelve a comprobarlo */}
      {!isGm && page.kind === "page" && !journal && !sheetId && (
        <OfflineVisit id={page.id} worldSlug={world.slug} path={href} />
      )}
      {draft && (
        <DraftBar
          worldSlug={world.slug}
          pageId={page.id}
          templateId={draft.templateId}
          name={draft.name}
        />
      )}
      {/* Ruta: solo los ancestros que se ven; los ocultos se omiten (PERMISSIONS §4) */}
      <nav aria-label="Ruta" className="text-wiki-muted flex flex-wrap items-center gap-1 text-sm">
        <Link href={`/w/${world.slug}`} className="hover:text-wiki-text">
          {world.name}
        </Link>
        {crumbs.map((crumb) => (
          <span key={crumb.id} className="flex gap-1">
            <span>›</span>
            <Link
              href={pageHref(world.slug, crumb.id, crumb.title)}
              className="hover:text-wiki-text"
            >
              {crumb.title}
            </Link>
          </span>
        ))}
      </nav>

      <header className="flex flex-col gap-1.5">
        <div className="t-label flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <span>{pageType}</span>
          {editedAt && (
            <time dateTime={editedAt} data-edited-at>
              {es.pageHeader.edited(timeAgo(editedAt))}
            </time>
          )}
          {/* EXP-08: contenido de una expansión */}
          {expansion && <ExpansionBadge name={expansion.name} icon={expansion.icon} />}
          {/* HIER-10: lore de una campaña o de una partida */}
          {scopeName && (
            <span className="border-wiki-border flex items-center gap-1 rounded-full border px-2 py-0.5">
              <FlagIcon size={12} aria-hidden />
              {scopeName}
            </span>
          )}
        </div>
        <div className="flex min-w-0 items-center gap-3">
          {editing ? (
            <PageIconButton
              worldId={world.id}
              worldSlug={world.slug}
              pageId={page.id}
              icon={page.icon}
            >
              {pageIcon}
            </PageIconButton>
          ) : (
            pageIcon
          )}
          {/* El diario, con la letra de siempre (Cinzel lo pone todo en mayúsculas) */}
          <h1
            className={`${journal ? "" : "font-display "}text-wiki-title min-w-0 text-3xl leading-tight font-bold break-words pane-md:text-[2.5rem]`}
          >
            {page.title}
          </h1>
        </div>
      </header>

      {canAskUnknown && (
        <RequestInfo
          worldSlug={world.slug}
          pageId={page.id}
          journalEntries={journalEntries}
          showButton={canRequest}
        />
      )}

      {/* FP.5: en una sección mía, su título, con quién la comparto y borrarla */}
      {writingEntry && myJournal && sectionSharing && (
        <SectionControls
          // Al guardar, lo nuevo llega del servidor y el formulario empieza de nuevo
          key={`${page.title}:${sectionSharing[0].join(",")}`}
          worldSlug={world.slug}
          pageId={page.id}
          folderId={myJournal.folderId}
          folderHref={`${pageHref(world.slug, myJournal.folderId)}?s=${page.id}#s-${page.id}`}
          title={page.title}
          companions={sectionSharing[1].map((companion) => ({
            participationId: companion.participationId,
            label: companion.playerName
              ? `${companion.characterName} (${companion.playerName})`
              : companion.characterName,
          }))}
          sharedWith={sectionSharing[0]}
          sharedNames={sectionSharing[0].map(
            (id) =>
              sectionSharing[1].find((companion) => companion.participationId === id)
                ?.characterName ?? "—",
          )}
        />
      )}
      {/* Una sección ajena (compartida conmigo, o el GM): volver a su cuaderno */}
      {journal?.kind === "page" && !writingEntry && (
        <Link
          href={`${pageHref(world.slug, journal.folderId)}#s-${page.id}`}
          className="text-wiki-link self-start text-sm hover:underline"
        >
          ← {es.journals.backToNotebook}
        </Link>
      )}

      {/* FP.5: la carpeta de un diario es un cuaderno continuo */}
      {journal?.kind === "folder" && (
        <JournalNotebook
          worldId={world.id}
          worldSlug={world.slug}
          folderId={page.id}
          participationId={journal.participationId}
          writer={!!myJournal}
          isGm={isGm}
          viewAs={viewAs?.id ?? null}
          selected={param(query.s)}
          day={param(query.d)}
          stamp={param(query.n)}
        />
      )}

      {/* DESIGN §4.1: el personaje activo no conoce esta página */}
      {!page.knownByActive && (
        <div
          role="note"
          className="rounded-wiki flex gap-3 border border-[var(--vis-unknown)] bg-[var(--wiki-panel-bg)] p-3"
        >
          <WarningIcon size={20} className="shrink-0 text-[var(--vis-unknown)]" />
          <div>
            <p className="font-bold text-[var(--vis-unknown)]">{es.pages.unknownBanner}</p>
            <p className="text-wiki-muted text-sm">{es.pages.unknownHint}</p>
          </div>
        </div>
      )}

      {/* El lienzo y la Infobox (las carpetas solo agrupan, TREE-02). En el móvil la Infobox va
          arriba; en pantallas anchas, a la derecha (PG-02) */}
      {isPage && (
        <div className="grid items-start gap-6 pane-lg:has-[[data-infobox-column]]:grid-cols-[minmax(0,1fr)_18rem]">
          {editing ? (
            <PageModeSwitch
              read={infoboxView}
              edit={
                <div data-infobox-column className="pane-lg:col-start-2 pane-lg:row-start-1">
                  <InfoboxEditor
                    worldId={world.id}
                    worldSlug={world.slug}
                    pageId={page.id}
                    title={page.title}
                    infobox={infobox}
                    images={images}
                    audiences={audienceOptions ?? emptyAudiences}
                    calendars={calendars}
                  />
                </div>
              }
            />
          ) : (
            infoboxView
          )}
          <div className="min-w-0 pane-lg:col-start-1 pane-lg:row-start-1">
            {editing ? (
              <PageModeSwitch
                read={readView}
                edit={
                  <BlockEditor
                    key={`${page.id}:${lastRestore}`}
                    worldId={world.id}
                    worldSlug={world.slug}
                    pageId={page.id}
                    initialBlocks={blocks}
                    initialImages={images}
                    editedSources={editedSources}
                    audiences={audienceOptions ?? emptyAudiences}
                    hasUnsaved={history.hasUnsaved}
                    collections={collectionsOf(tree)}
                    maps={mapOptions.map((map) => ({ id: map.id, name: map.name }))}
                    dungeons={dungeonOptions.map((dungeon) => ({
                      id: dungeon.id,
                      name: dungeon.name,
                    }))}
                    properties={sheetProperties}
                  />
                }
              />
            ) : writingEntry ? (
              // Mi entrada del diario: la escribo yo (sin "¿Quién lo ve?" ni puntos de guardado)
              <BlockEditor
                worldId={world.id}
                worldSlug={world.slug}
                pageId={page.id}
                initialBlocks={blocks}
                initialImages={images}
                audiences={emptyAudiences}
                hasUnsaved={false}
                properties={sheetProperties}
                playerMode
                privateBlocks
              />
            ) : (
              readView
            )}
          </div>
        </div>
      )}

      {collection && (
        <CollectionView
          worldId={world.id}
          worldSlug={world.slug}
          data={collection}
          images={collectionImages}
          editing={editing}
          audiences={audienceOptions}
          collections={collectionsOf(tree)}
          expansions={expansions}
          columnExpansions={columnExpansions}
          calendars={calendars}
        />
      )}

      {!journal && (children.length > 0 || (page.kind === "folder" && !collection)) && (
        <FolderContents
          worldSlug={world.slug}
          title={page.kind === "folder" ? es.pages.childrenTitle : es.pages.subpagesTitle}
          asGm={editing}
          items={children.map((child) => ({
            id: child.id,
            title: child.title,
            href: pageHref(world.slug, child.id, child.title),
            kind: child.ownCollectionId
              ? "collection"
              : child.kind === "folder"
                ? "folder"
                : "page",
            icon: child.icon,
            image: childImages[child.id] ?? null,
            inside: pageCount(child.children),
            visibility: editing ? child.visibility : null,
            updatedAt: childDates[child.id] ?? null,
            unknown: !child.knownByActive,
          }))}
          action={
            editing && (
              <CreatePageForm
                worldId={world.id}
                worldSlug={world.slug}
                parentId={page.id}
                templates={templates}
                label={es.folderContents.newHere}
              />
            )
          }
        />
      )}

      {/* F11c: los eventos de tu partida que enlazan esta página (no dibuja nada si no hay) */}
      {playthroughEvents && (
        <PagePlaythroughEvents
          worldSlug={world.slug}
          events={playthroughEvents}
          calendars={eventCalendars ?? []}
          asGm={editing}
        />
      )}

      {pageLayers && pageNotes && (
        <PageLayers
          worldSlug={world.slug}
          pageId={page.id}
          layers={pageLayers}
          notes={pageNotes}
          scopes={layerScopes}
          isGm={isGm && !viewAs}
          table={noteTable}
          current={
            currentPlaythrough
              ? {
                  campaignId: currentPlaythrough.campaignId,
                  playthroughId: currentPlaythrough.id,
                }
              : null
          }
        />
      )}

      {/* PG-06: quién menciona esta página (solo lo que quien lee puede ver) */}
      {!draft && <Backlinks groups={backlinks} worldSlug={world.slug} />}

      {/* F10a: lo relacionado y el grafo local (las del diario no son parte del grafo). Llega después, sin demorar el
          texto; Cytoscape se carga recién al desplegar el panel */}
      {!journal && (page.kind === "page" || page.kind === "folder") && (
        <Suspense fallback={null}>
          <PageRelated
            worldId={world.id}
            worldSlug={world.slug}
            pageId={page.id}
            pageTitle={page.title}
            viewAs={viewAs?.id ?? null}
            audiences={editing ? audienceOptions : null}
            mentionedBy={backlinks.map((group) => group.pageId)}
          />
        </Suspense>
      )}

      {/* Solo el GM editando: un jugador (o «Ver como…») no recibe ningún control ni indicio */}
      {editing && !draft && audienceOptions && (
        <PageCapsule
          key={`gm:${page.id}`}
          worldId={world.id}
          worldSlug={world.slug}
          page={{
            id: page.id,
            title: page.title,
            visibility: page.visibility ?? "gm",
            visibleTo: page.visibleTo,
          }}
          audiences={audienceOptions}
          currentPlaythrough={world.currentPlaythrough}
          imageTabs={isPage ? infobox.images : null}
          images={images}
          sheetHref={sheetId ? sheetPath(world.slug, sheetId) : null}
          lead={isPage ? <PageModeButton /> : null}
        >
          <DrawerRow icon={PencilSimpleIcon} title={es.pages.rename} value={page.title}>
            <RenamePageForm key={page.title} pageId={page.id} title={page.title} />
          </DrawerRow>
          <DrawerRow icon={TagIcon} title={es.pageHeader.rows.alias} value={aliases.join(", ")}>
            <AliasesForm key={`aliases:${aliases.join("|")}`} pageId={page.id} aliases={aliases} />
          </DrawerRow>
          <DrawerRow
            icon={ArrowsLeftRightIcon}
            title={es.pageHeader.rows.move}
            value={parentCrumb && "id" in parentCrumb ? parentCrumb.title : es.pages.moveRoot}
          >
            <MovePageForm
              worldId={world.id}
              pageId={page.id}
              currentParentId={node?.parentId ?? null}
              targets={moveTargets(tree, page.id)}
            />
          </DrawerRow>
          <DrawerRow
            icon={FlagIcon}
            title={es.pageHeader.rows.scope}
            value={scopeName ?? es.scope.world}
          >
            <ScopeSelect
              key={badges.scope ? `${badges.scope.kind}:${badges.scope.id}` : "world"}
              pageId={page.id}
              value={badges.scope ? `${badges.scope.kind}:${badges.scope.id}` : "world"}
              campaigns={audienceOptions.campaigns}
              playthroughs={audienceOptions.playthroughs}
            />
          </DrawerRow>
          {expansions.length > 0 && (
            <DrawerRow
              icon={PuzzlePieceIcon}
              title={es.pageHeader.rows.expansion}
              value={expansion?.name ?? es.expansions.none}
            >
              <ExpansionSelect
                key={`expansion:${expansion?.id ?? ""}`}
                target="page"
                targetId={page.id}
                value={expansion?.id ?? null}
                expansions={expansions}
              />
            </DrawerRow>
          )}
          {collectionId && (
            <DrawerRow
              icon={LayoutIcon}
              title={es.pageHeader.rows.template}
              value={
                templates.find((template) => template.id === defaultTemplateId)?.name ??
                es.templates.none
              }
            >
              <DefaultTemplateSelect
                key={defaultTemplateId ?? ""}
                collectionId={collectionId}
                value={defaultTemplateId}
                templates={templates}
              />
            </DrawerRow>
          )}
          {isPage && (
            <DrawerRow
              icon={ClockCounterClockwiseIcon}
              title={es.pageHeader.rows.history}
              value={history.points.length > 0 ? String(history.points.length) : undefined}
            >
              <PageHistoryPanel history={history} />
            </DrawerRow>
          )}
          <DrawerMore>
            <CreatePageForm
              worldId={world.id}
              worldSlug={world.slug}
              parentId={page.id}
              templates={templates}
              label={es.pages.newSubpage}
            />
            {isPage && (
              <SaveAsTemplate
                worldSlug={world.slug}
                pageId={page.id}
                title={page.title}
                templates={templates}
              />
            )}
            {/* F11b: las del diario no van a la línea de tiempo */}
            {!journal && (
              <AddToTimeline
                key={`timeline:${page.id}`}
                worldSlug={world.slug}
                pageId={page.id}
                pageTitle={page.title}
              />
            )}
            {!node?.collectionId && (
              <CollectionToggle worldId={world.id} pageId={page.id} collectionId={collectionId} />
            )}
            <form action={setPageKind}>
              <input type="hidden" name="pageId" value={page.id} />
              <input type="hidden" name="kind" value={isFolder ? "page" : "folder"} />
              <button
                type="submit"
                className="text-wiki-link flex items-center gap-1 text-sm hover:underline"
              >
                {isFolder ? <FileTextIcon size={14} /> : <FolderIcon size={14} />}
                {isFolder ? es.pages.toPage : es.pages.toFolder}
              </button>
            </form>
            <TrashPageButton
              pageId={page.id}
              worldSlug={world.slug}
              title={page.title}
              protect={children.length > 0 || countBlocks(blocks) >= PROTECTED_BLOCKS}
            />
          </DrawerMore>
        </PageCapsule>
      )}
    </article>
  );
  return (
    <PageModeProvider key={page.id} initialEditing={initialEditing} stamp={crypto.randomUUID()}>
      {article}
    </PageModeProvider>
  );
}
