import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CatalogAbilities } from "@/components/catalog/catalog-abilities";
import { CatalogMinis } from "@/components/catalog/catalog-minis";
import { CatalogScreen } from "@/components/catalog/catalog-screen";
import { SheetNotes } from "@/components/character-sheet/sheet-notes";
import { es } from "@/i18n/es";
import { catalogTakeTarget, panelState } from "@/lib/sheets/inventory";
import { getCatalogAbilities, getSheetIdsWithAbilities } from "@/server/queries/abilities";
import { getImageUrls, imageAssetIds } from "@/server/queries/assets";
import { getPageBlocks } from "@/server/queries/blocks";
import { getWorldCombatSettings } from "@/server/queries/combat";
import { getMiniTemplates, getWorldMinis } from "@/server/queries/minis";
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
  const tab =
    query.tab === "habilidades"
      ? "habilidades"
      : query.tab === "minifichas"
        ? "minifichas"
        : "objetos";
  const [
    all,
    options,
    sheetList,
    withObjects,
    effectTargets,
    recipe,
    abilities,
    withAbilities,
    models,
    miniTemplates,
    combatSettings,
  ] = await Promise.all([
    getCatalogItems(world.id),
    getCatalogOptions(world.id),
    gmEditor ? getWorldSheetList(world.id) : Promise.resolve([]),
    getSheetIdsWithObjects(world.id),
    getWorldEffectTargets(world.id),
    getWorldEffectRecipe(world.id),
    tab === "habilidades" ? getCatalogAbilities(world.id) : Promise.resolve([]),
    tab === "habilidades" ? getSheetIdsWithAbilities(world.id) : Promise.resolve(new Set<string>()),
    tab === "minifichas" ? getWorldMinis(world.id) : Promise.resolve([]),
    tab === "minifichas" && gmEditor ? getMiniTemplates(world.id) : Promise.resolve([]),
    tab === "habilidades" && gmEditor
      ? getWorldCombatSettings(world.id).catch(() => null)
      : Promise.resolve(null),
  ]);
  const items = gmEditor ? all : all.filter((item) => item.isPublic);
  const active = world.myParticipations.find((part) => part.id === world.activeParticipationId);
  const activeSheet = active?.sheetId && withObjects.has(active.sheetId) ? active.sheetId : null;
  const activeAbilitySheet =
    active?.sheetId && withAbilities.has(active.sheetId) ? active.sheetId : null;
  const panel = panelState(typeof query.objeto === "string" ? query.objeto : undefined, items);
  const openAbility =
    tab === "habilidades" && typeof query.habilidad === "string"
      ? (abilities.find((ability) => ability.id === query.habilidad) ?? null)
      : null;
  const pageId =
    tab === "habilidades"
      ? (openAbility?.pageId ?? null)
      : panel.kind === "open"
        ? panel.item.pageId
        : null;
  const [blocks, audiences, history] = await Promise.all([
    pageId ? getPageBlocks(pageId, viewAs?.id) : Promise.resolve([]),
    gmEditor && pageId ? getAudienceOptions(world.id) : Promise.resolve(null),
    gmEditor && pageId ? getPageHistory(pageId) : Promise.resolve({ hasUnsaved: false }),
  ]);
  const images = await getImageUrls(imageAssetIds(blocks));
  const notes = pageId ? (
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
  ) : null;
  // Dónde cae lo que se invoca: un jugador, a su personaje activo; el GM, suelto en la partida en curso
  const invokeTarget = viewAs
    ? null
    : world.myRole === "gm"
      ? world.currentPlaythrough
        ? { playthroughId: world.currentPlaythrough.id, ownerParticipationId: null }
        : null
      : active?.playthroughId
        ? { playthroughId: active.playthroughId, ownerParticipationId: active.id }
        : null;
  return (
    <CatalogScreen
      tab={tab}
      minisView={
        tab === "minifichas" ? (
          <CatalogMinis
            worldSlug={world.slug}
            models={models}
            templates={miniTemplates}
            isGm={gmEditor}
            invokeTarget={invokeTarget}
          />
        ) : null
      }
      abilitiesView={
        tab === "habilidades" ? (
          <CatalogAbilities
            worldSlug={world.slug}
            abilities={abilities}
            categories={options.abilityCategories ?? []}
            effectTargets={effectTargets}
            recipe={recipe}
            isGm={gmEditor}
            combatEnabled={combatSettings?.system === "rolleandou"}
            takeTarget={viewAs ? null : catalogTakeTarget(world.myRole, activeAbilitySheet)}
            sheets={sheetList
              .filter((sheet) => withAbilities.has(sheet.sheetId))
              .map((sheet) => ({
                sheetId: sheet.sheetId,
                label: `${sheet.characterName} · ${sheet.playthroughName}`,
              }))}
            openId={openAbility?.id ?? null}
            page={notes}
          />
        ) : null
      }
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
      itemPage={notes}
    />
  );
}
