import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CatalogScreen } from "@/components/catalog/catalog-screen";
import { SheetNotes } from "@/components/character-sheet/sheet-notes";
import { es } from "@/i18n/es";
import { catalogTakeTarget, panelState } from "@/lib/sheets/inventory";
import { getImageUrls, imageAssetIds } from "@/server/queries/assets";
import { getPageBlocks } from "@/server/queries/blocks";
import { getWorldEffectRecipe, getWorldEffectTargets } from "@/server/queries/effects";
import {
  getCatalogItems,
  getCatalogOptions,
  getSheetIdsWithObjects,
} from "@/server/queries/inventory";
import { getAudienceOptions } from "@/server/queries/pages";
import { getPageHistory } from "@/server/queries/save-points";
import { getWorldSheetList } from "@/server/queries/sheets";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";

export const metadata: Metadata = { title: `${es.nav.catalog} — ${es.app.name}` };

// El catálogo del mundo. El GM ve todo; los jugadores, solo lo visible. "Ver como…" muestra lo que
// ve un jugador, sin poder tomar nada.
export default function CatalogPage(props: PageProps<"/w/[worldSlug]/catalogo">) {
  return (
    <Suspense fallback={<p className="text-wiki-muted">{es.panel.loading}</p>}>
      <CatalogContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function CatalogContent({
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
  const gmEditor = world.myRole === "gm" && !viewAs;
  const [all, options, sheetList, withObjects, effectTargets, recipe] = await Promise.all([
    getCatalogItems(world.id),
    getCatalogOptions(world.id),
    gmEditor ? getWorldSheetList(world.id) : Promise.resolve([]),
    getSheetIdsWithObjects(world.id),
    getWorldEffectTargets(world.id),
    getWorldEffectRecipe(world.id),
  ]);
  const items = gmEditor ? all : all.filter((item) => item.isPublic);
  const active = world.myParticipations.find((part) => part.id === world.activeParticipationId);
  const activeSheet = active?.sheetId && withObjects.has(active.sheetId) ? active.sheetId : null;
  const panel = panelState(typeof query.objeto === "string" ? query.objeto : undefined, items);
  const pageId = panel.kind === "open" ? panel.item.pageId : null;
  const [blocks, audiences, history] = await Promise.all([
    pageId ? getPageBlocks(pageId, viewAs?.id) : Promise.resolve([]),
    gmEditor && pageId ? getAudienceOptions(world.id) : Promise.resolve(null),
    gmEditor && pageId ? getPageHistory(pageId) : Promise.resolve({ hasUnsaved: false }),
  ]);
  const images = await getImageUrls(imageAssetIds(blocks));
  return (
    <CatalogScreen
      worldSlug={world.slug}
      items={items}
      options={options}
      effectTargets={effectTargets}
      recipe={recipe}
      isGm={gmEditor}
      takeTarget={viewAs ? null : catalogTakeTarget(world.myRole, activeSheet)}
      sheets={sheetList
        .filter((sheet) => withObjects.has(sheet.sheetId))
        .map((sheet) => ({
          sheetId: sheet.sheetId,
          label: `${sheet.characterName} · ${sheet.playthroughName}`,
        }))}
      panel={panel}
      itemPage={
        pageId ? (
          <SheetNotes
            key={pageId}
            worldId={world.id}
            worldSlug={world.slug}
            pageId={pageId}
            blocks={blocks}
            images={images}
            variables={{}}
            mode={gmEditor ? "gm" : "read"}
            audiences={audiences}
            hasUnsaved={history.hasUnsaved}
          />
        ) : null
      }
    />
  );
}
