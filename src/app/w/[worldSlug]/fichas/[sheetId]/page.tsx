import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { PendingProposals } from "@/components/agents/pending-proposals";
import { MiniHeader } from "@/components/character-sheet/minis/mini-header";
import { GmNotes } from "@/components/character-sheet/gm-notes";
import { SheetNotes } from "@/components/character-sheet/sheet-notes";
import { SheetScreen } from "@/components/character-sheet/sheet-screen";
import { SheetTodos } from "@/components/character-sheet/sheet-todos";
import { es } from "@/i18n/es";
import { sheetFileText } from "@/lib/sheets/import/build-file";
import type { AbilitySummary, SheetAbility } from "@/lib/sheets/abilities";
import { resolveSheetEffects } from "@/lib/sheets/effects";
import { panelState } from "@/lib/sheets/inventory";
import { noteAbilities } from "@/lib/sheets/note-abilities";
import { noteImages } from "@/lib/sheets/note-images";
import { matchEntityImages, pickSheetImages } from "@/lib/sheets/sheet-images";
import { TextLinksProvider } from "@/components/links/linked-text";
import { resolveTextLinks } from "@/lib/links/text-links";
import { OpenJournalButton } from "@/components/journals/journal-forms";
import { JournalNotebook } from "@/components/journals/journal-notebook";
import { MINIS_MODULE } from "@/lib/sheets/definition";
import { sheetPath } from "@/lib/sheet-path";
import { CanonicalPagePath } from "@/components/pages/canonical-page-path";
import { getSheetAddress } from "@/server/queries/addresses";
import { getImageUrls, imageAssetIds } from "@/server/queries/assets";
import { getJournalFolderId } from "@/server/queries/journals";
import { getCatalogAbilities, getSheetAbilities } from "@/server/queries/abilities";
import { getPageBlocks } from "@/server/queries/blocks";
import { getCharacterCover, getSubpageImages } from "@/server/queries/sheet-images";
import { getBarCatalog } from "@/server/queries/bar-catalog";
import { getSheetEffects } from "@/server/queries/effects";
import { getCatalogItems, getSheetInventory } from "@/server/queries/inventory";
import {
  getMiniScreenInfo,
  getMiniTemplates,
  getMiniTitle,
  getOwnedMinis,
  getWorldMinis,
} from "@/server/queries/minis";
import { getAudienceOptions, getWorldTree } from "@/server/queries/pages";
import { getPageHistory } from "@/server/queries/save-points";
import { getWorldCombatSettings } from "@/server/queries/combat";
import { getPlaythroughName, getSheet, getSheetLockedVariables } from "@/server/queries/sheets";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";
import { getPageAnchors } from "@/server/queries/anchors";
import { getSheetGmNotes, getSheetTodos } from "@/server/queries/sheet-extras";
import { getSheetTabs } from "@/server/queries/sheet-tabs";

// El título de la pestaña: «Ficha» o, en una mini-ficha, su nombre
export async function generateMetadata(
  props: PageProps<"/w/[worldSlug]/fichas/[sheetId]">,
): Promise<Metadata> {
  const { sheetId } = await props.params;
  const mini = z.uuid().safeParse(sheetId).success ? await getMiniTitle(sheetId) : null;
  return { title: `${mini ?? es.sheets.title} — ${es.app.name}` };
}

// La ficha de un personaje en una partida: la ven su jugador y el GM (y, de los módulos públicos,
// quienes juegan esa partida). "Ver como…" muestra lo que ve ese personaje, sin poder cambiarlo.
// Una mini-ficha usa la misma pantalla, con su encabezado; un modelo del catálogo solo lo abre el GM.
export default function SheetPage(props: PageProps<"/w/[worldSlug]/fichas/[sheetId]">) {
  return (
    <Suspense fallback={<p className="text-wiki-muted">{es.panel.loading}</p>}>
      <SheetContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function SheetContent({
  params,
  searchParams,
}: {
  params: Promise<{ worldSlug: string; sheetId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ worldSlug, sheetId }, query] = await Promise.all([params, searchParams]);
  if (!z.uuid().safeParse(sheetId).success) notFound();
  const world = await getWorldContext(worldSlug);
  if (!world) notFound();
  const viewAs = await getViewAs(world);
  const [sheet, locked, inventory, effects, abilities] = await Promise.all([
    getSheet(sheetId, viewAs?.id),
    getSheetLockedVariables(sheetId, viewAs?.id),
    getSheetInventory(sheetId, viewAs?.id),
    getSheetEffects(sheetId, viewAs?.id),
    getSheetAbilities(sheetId, viewAs?.id),
  ]);
  if (!sheet || sheet.worldId !== world.id) notFound();

  const isGm = world.myRole === "gm";
  if (sheet.kind === "model" && !isGm) notFound();
  // Quien maneja la mini-ficha (fuera de «Ver como…»); una despedida solo se mira
  const manages = !viewAs && (sheet.viewer === "gm" || sheet.viewer === "owner");
  const canEdit = manages && !sheet.mini?.dismissed;
  // Las notas viven en una página que el compañero de partida no ve
  const showNotes = sheet.viewer !== "mate";
  const gmEditor = isGm && !viewAs;
  // La pestaña de mini-fichas es de los personajes que tienen ese módulo (un compañero solo lo ve si es público)
  const hasMinisTab =
    sheet.kind === "character" && sheet.modules.some((module) => module.key === MINIS_MODULE);
  const panel = panelState(
    typeof query.objeto === "string" ? query.objeto : undefined,
    inventory?.items ?? [],
  );
  // La página de un objeto tampoco la ve un compañero
  const itemPageId = panel.kind === "open" && showNotes ? panel.item.pageId : null;
  const abilityList: (AbilitySummary | SheetAbility)[] = abilities?.abilities ?? [];
  const abilityPanel = panelState(
    typeof query.habilidad === "string" ? query.habilidad : undefined,
    abilityList,
  );
  // La página de una habilidad tampoco la ve un compañero (ni existe en su resumen)
  const abilityPageId =
    abilityPanel.kind === "open" && showNotes && "pageId" in abilityPanel.item
      ? abilityPanel.item.pageId
      : null;
  const [
    blocks,
    audiences,
    history,
    itemBlocks,
    itemHistory,
    catalog,
    abilityBlocks,
    abilityHistory,
    catalogAbilities,
    miniCards,
    miniTemplates,
    miniModels,
    combatSettings,
    subpageImages,
    coverId,
    barCatalog,
    playthroughName,
    address,
    todos,
    gmNotes,
    anchors,
  ] = await Promise.all([
    showNotes ? getPageBlocks(sheet.pageId, viewAs?.id) : Promise.resolve([]),
    gmEditor ? getAudienceOptions(world.id) : Promise.resolve(null),
    gmEditor ? getPageHistory(sheet.pageId) : Promise.resolve({ hasUnsaved: false }),
    itemPageId ? getPageBlocks(itemPageId, viewAs?.id) : Promise.resolve([]),
    gmEditor && itemPageId ? getPageHistory(itemPageId) : Promise.resolve({ hasUnsaved: false }),
    canEdit ? getCatalogItems(world.id) : Promise.resolve([]),
    abilityPageId ? getPageBlocks(abilityPageId, viewAs?.id) : Promise.resolve([]),
    gmEditor && abilityPageId
      ? getPageHistory(abilityPageId)
      : Promise.resolve({ hasUnsaved: false }),
    canEdit && abilities ? getCatalogAbilities(world.id) : Promise.resolve(null),
    hasMinisTab ? getOwnedMinis(sheet.id, viewAs?.id) : Promise.resolve([]),
    hasMinisTab && gmEditor ? getMiniTemplates(world.id) : Promise.resolve([]),
    hasMinisTab && canEdit ? getWorldMinis(world.id) : Promise.resolve([]),
    // «En combate» solo se ofrece a quien puede editar y en mundos con el sistema Rolleandou
    canEdit && abilityPanel.kind === "open"
      ? getWorldCombatSettings(world.id).catch(() => null)
      : Promise.resolve(null),
    // Lo importado deja sus fotos en las páginas que cuelgan de la ficha (el compañero no las ve)
    showNotes ? getSubpageImages(world.id, sheet.pageId, viewAs?.id) : Promise.resolve([]),
    // La portada elegida a mano: solo la busca quien ve las notas (un compañero ve la automática)
    showNotes && sheet.kind === "character" && sheet.participationId
      ? getCharacterCover(sheet.participationId)
      : Promise.resolve(null),
    // Las barras del mundo, para sumar una con un clic: solo a quien puede editar
    canEdit ? getBarCatalog(world.id) : Promise.resolve([]),
    sheet.kind === "character" ? getPlaythroughName(sheet.playthroughId) : Promise.resolve(null),
    // Lo que muestra la barra: «los-lobos/lyra». Las mini-fichas y los modelos conservan el código
    sheet.kind === "character" ? getSheetAddress(sheet.id) : Promise.resolve(null),
    showNotes && sheet.kind === "character"
      ? getSheetTodos(sheet.id, viewAs?.id)
      : Promise.resolve([]),
    // Las notas secretas: a quien no es el GM (o mira con «Ver como…») no le llega ni la sección
    gmEditor ? getSheetGmNotes(sheet.id) : Promise.resolve(null),
    // Lo que el GM ancló en las notas: la base manda solo lo que ve quien mira
    showNotes && sheet.kind === "character"
      ? getPageAnchors(world.id, sheet.pageId, viewAs?.id)
      : Promise.resolve(null),
  ]);
  // Las pestañas propias y sus páginas: un compañero no recibe ni unas ni otras
  const custom = showNotes ? await getSheetTabs(sheet.id) : { tabs: [], pageIds: [] };
  const tabPages = await Promise.all(
    custom.pageIds.map(async (pageId) => {
      const [pageBlocks, pageHistory] = await Promise.all([
        getPageBlocks(pageId, viewAs?.id),
        gmEditor ? getPageHistory(pageId) : Promise.resolve({ hasUnsaved: false }),
      ]);
      return { pageId, blocks: pageBlocks, hasUnsaved: pageHistory.hasUnsaved };
    }),
  );
  const picked = pickSheetImages(subpageImages, sheet.character.portraitAssetId, coverId);
  const portraitId = picked.portraitId;
  // La imagen de cada habilidad u objeto: la que está bajo un título con su nombre
  const entityImageIds = matchEntityImages(subpageImages, [
    ...abilityList.map(({ id, name }) => ({ id, name })),
    ...(inventory?.items ?? []).map(({ id, name }) => ({ id, name })),
  ]);
  const images = await getImageUrls([
    ...imageAssetIds(blocks),
    ...imageAssetIds(itemBlocks),
    ...imageAssetIds(abilityBlocks),
    ...tabPages.flatMap((page) => imageAssetIds(page.blocks)),
    ...(portraitId ? [portraitId] : []),
    ...(coverId ? [coverId] : []),
    ...subpageImages.map((image) => image.assetId),
    ...miniCards.flatMap((card) => (card.portraitAssetId ? [card.portraitAssetId] : [])),
  ]);
  // Los números ya con los efectos de lo equipado y lo prendido
  const { variables } = resolveSheetEffects(sheet.fields, locked, effects, inventory?.items ?? []);
  // «Trabajar con mi IA»: solo la dueña o el dueño de una ficha de personaje, y nunca con «Ver como…»
  // (el GM mira la ficha con los campos ocultos: el archivo no se arma para él)
  const aiFile =
    !viewAs && sheet.viewer === "owner" && sheet.kind === "character"
      ? sheetFileText(sheet, es.sheetAi.instructions)
      : null;
  const mode = canEdit ? (gmEditor ? "gm" : "owner") : "read";
  // Las imágenes de las notas: la galería «Aspecto» y la imagen de las tarjetas del Resumen
  // (las de las notas de la ficha primero; después, las de la información importada)
  const captionOf = new Map(subpageImages.map((image) => [image.assetId, image.caption]));
  const galleryOf = (assetId: string, caption: string) => {
    const image = images[assetId];
    return image ? [{ assetId, url: image.url, thumbUrl: image.thumbUrl, caption }] : [];
  };
  const ownGallery = noteImages(blocks).flatMap(({ assetId, caption }) =>
    galleryOf(assetId, caption),
  );
  const gallery = [
    ...ownGallery,
    ...picked.galleryIds.flatMap((assetId) => galleryOf(assetId, captionOf.get(assetId) ?? "")),
  ];
  const [firstImage, secondImage] = ownGallery;
  const sectionImages = {
    ...Object.fromEntries(
      Object.entries(picked.sections).flatMap(([tab, assetId]) =>
        galleryOf(assetId, "").map((image) => [tab, image]),
      ),
    ),
    ...(firstImage ? { trasfondo: firstImage } : {}),
    ...(secondImage || firstImage ? { notas: secondImage ?? firstImage } : {}),
  };
  const cover = (picked.coverId && images[picked.coverId]) || null;
  const entityImages = Object.fromEntries(
    Object.entries(entityImageIds).flatMap(([id, assetId]) => {
      const image = images[assetId];
      return image ? [[id, image]] : [];
    }),
  );
  // Elegir retrato y portada: quien maneja la ficha de un personaje, entre las imágenes que ve
  const pickable = [
    // (las que ya están puestas, primero: una subida desde acá no está en ninguna página)
    ...(portraitId ? [portraitId] : []),
    ...(coverId ? [coverId] : []),
    ...noteImages(blocks).map(({ assetId }) => assetId),
    ...subpageImages.map((image) => image.assetId),
  ];
  const imagePicker =
    canEdit && sheet.kind === "character" && sheet.participationId
      ? {
          participationId: sheet.participationId,
          options: [...new Set(pickable)].flatMap((assetId) => {
            const image = images[assetId];
            return image ? [{ assetId, image }] : [];
          }),
          portraitId,
          coverId: picked.coverId,
        }
      : null;
  // El diario va como pestaña de la ficha: lo escribe su dueño (fuera de «Ver como…») y el GM lo lee
  const mine =
    sheet.viewer === "owner" && !viewAs && sheet.kind === "character"
      ? world.myParticipations.find((part) => part.sheetId === sheet.id)
      : undefined;
  const readsJournal = !mine && isGm && sheet.kind === "character" && sheet.participationId;
  const journalFolder = mine
    ? (mine.journalPageId ?? null)
    : readsJournal && sheet.participationId
      ? await getJournalFolderId(sheet.participationId)
      : null;
  const journalOwner = mine?.id ?? sheet.participationId;
  const notebook =
    journalFolder && journalOwner ? (
      <JournalNotebook
        worldId={world.id}
        worldSlug={world.slug}
        folderId={journalFolder}
        participationId={journalOwner}
        writer={Boolean(mine)}
        isGm={isGm}
        viewAs={mine ? null : (viewAs?.id ?? null)}
        selected={typeof query.s === "string" ? query.s : null}
        day={typeof query.d === "string" ? query.d : null}
        stamp={typeof query.n === "string" ? query.n : null}
      />
    ) : mine ? (
      <div className="flex flex-col gap-2">
        <p className="text-wiki-muted">{es.journals.notOpened(mine.label)}</p>
        <OpenJournalButton worldSlug={world.slug} participationId={mine.id} />
      </div>
    ) : readsJournal ? (
      <p className="text-wiki-muted">{es.journals.notOpened(sheet.character.name)}</p>
    ) : null;
  const journal = notebook && (
    <div className="flex flex-col gap-[22px]">
      <SheetTodos worldSlug={world.slug} sheetId={sheet.id} todos={todos} canEdit={canEdit} />
      {notebook}
    </div>
  );
  const miniInfo =
    sheet.kind === "mini" && sheet.mini
      ? await getMiniScreenInfo(sheet.playthroughId, sheet.mini.ownerParticipationId, gmEditor)
      : null;
  // Los [[enlaces]] de las descripciones llevan a las páginas que ve quien mira (el árbol ya viene filtrado)
  const linkedTexts = [
    ...[...abilityList, ...(inventory?.items ?? [])].map((row) => row.description),
    ...todos.map((todo) => todo.text),
    ...(gmNotes ?? []).map((note) => note.text),
    // Lo escrito en los bloques de texto y las tareas de las pestañas propias
    ...custom.tabs.flatMap((tab) =>
      tab.blocks.flatMap((block) =>
        block.type === "text"
          ? [block.text]
          : block.type === "checklist"
            ? block.items.map((item) => item.text)
            : block.type === "stages"
              ? [
                  block.text,
                  ...block.stages.flatMap((stage) => stage.abilities.map((one) => one.text)),
                ]
              : [],
      ),
    ),
  ].filter((text) => text.includes("[["));
  const textLinks =
    linkedTexts.length > 0
      ? resolveTextLinks(linkedTexts, await getWorldTree(world.id, viewAs?.id), sheet.pageId)
      : {};
  return (
    <TextLinksProvider worldSlug={world.slug} links={textLinks}>
      {address && <CanonicalPagePath href={sheetPath(world.slug, address)} />}
      {/* T10c: lo que propuso la IA de cada uno para su ficha */}
      {!viewAs && sheet.viewer === "owner" && sheet.kind === "character" && (
        <PendingProposals worldId={world.id} worldSlug={world.slug} sheetId={sheet.id} />
      )}
      <SheetScreen
        key={sheet.id}
        worldSlug={world.slug}
        sheet={sheet}
        portrait={(portraitId && images[portraitId]) || null}
        cover={cover}
        imagePicker={imagePicker}
        entityImages={entityImages}
        barCatalog={barCatalog}
        locked={locked}
        canEdit={canEdit}
        isGm={isGm}
        journal={journal}
        gallery={gallery}
        anchors={anchors}
        sectionImages={sectionImages}
        playthroughName={playthroughName}
        inventory={inventory}
        effects={effects}
        catalog={catalog}
        abilities={abilities}
        catalogAbilities={catalogAbilities}
        combatEnabled={combatSettings?.system === "rolleandou"}
        aiFile={aiFile}
        abilityPanel={abilityPanel}
        minis={
          hasMinisTab
            ? { cards: miniCards, templates: miniTemplates, images, models: miniModels }
            : null
        }
        header={
          sheet.kind === "model" && sheet.mini ? (
            <MiniHeader
              key={sheet.id}
              worldSlug={world.slug}
              sheet={sheet}
              ownerSheetHref={null}
              isGm={gmEditor}
              canEdit={manages}
              participations={[]}
            />
          ) : sheet.mini && miniInfo ? (
            <MiniHeader
              key={sheet.id}
              worldSlug={world.slug}
              sheet={sheet}
              ownerSheetHref={
                miniInfo.ownerSheetId
                  ? sheetPath(world.slug, miniInfo.ownerSheetId)
                  : `/w/${world.slug}/fichas`
              }
              isGm={gmEditor}
              canEdit={manages}
              participations={miniInfo.participations}
            />
          ) : null
        }
        abilityPage={
          abilityPageId ? (
            <SheetNotes
              key={abilityPageId}
              worldId={world.id}
              worldSlug={world.slug}
              pageId={abilityPageId}
              blocks={abilityBlocks}
              images={images}
              variables={variables}
              mode={mode}
              audiences={audiences}
              hasUnsaved={abilityHistory.hasUnsaved}
            />
          ) : null
        }
        panel={panel}
        itemPage={
          itemPageId ? (
            <SheetNotes
              key={itemPageId}
              worldId={world.id}
              worldSlug={world.slug}
              pageId={itemPageId}
              blocks={itemBlocks}
              images={images}
              variables={variables}
              mode={mode}
              audiences={audiences}
              hasUnsaved={itemHistory.hasUnsaved}
            />
          ) : null
        }
        noteAbilities={noteAbilities(blocks)}
        customTabs={custom.tabs}
        tabPages={Object.fromEntries(
          tabPages.map((page) => [
            page.pageId,
            <SheetNotes
              key={page.pageId}
              worldId={world.id}
              worldSlug={world.slug}
              pageId={page.pageId}
              blocks={page.blocks}
              images={images}
              variables={variables}
              mode={mode}
              audiences={audiences}
              hasUnsaved={page.hasUnsaved}
            />,
          ]),
        )}
        notes={
          showNotes ? (
            <>
              <SheetNotes
                worldId={world.id}
                worldSlug={world.slug}
                pageId={sheet.pageId}
                blocks={blocks}
                images={images}
                variables={variables}
                mode={mode}
                audiences={audiences}
                hasUnsaved={history.hasUnsaved}
              />
              {gmNotes && <GmNotes worldSlug={world.slug} sheetId={sheet.id} notes={gmNotes} />}
            </>
          ) : null
        }
      />
    </TextLinksProvider>
  );
}
