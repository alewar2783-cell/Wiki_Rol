import { notFound } from "next/navigation";
import { z } from "zod";
import { TextLinksProvider } from "@/components/links/linked-text";
import { resolveTextLinks } from "@/lib/links/text-links";
import { resolveSheetEffects } from "@/lib/sheets/effects";
import { getSheetAbilities } from "@/server/queries/abilities";
import { getImageUrls, imageAssetIds } from "@/server/queries/assets";
import { getPageBlocks } from "@/server/queries/blocks";
import { getWorldCombatSettings } from "@/server/queries/combat";
import { getSheetEffects } from "@/server/queries/effects";
import { getSheetInventory } from "@/server/queries/inventory";
import { getAudienceOptions, getWorldTree } from "@/server/queries/pages";
import { getPageHistory } from "@/server/queries/save-points";
import { getSheet, getSheetLockedVariables } from "@/server/queries/sheets";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";
import { SheetNotes } from "./sheet-notes";
import { SheetAbilityScreen, SheetItemScreen } from "./sheet-part";

/**
 * Un objeto o una habilidad de una ficha. Pide solo lo suyo, no la ficha entera: por eso abre rápido. Los permisos son los
 * de la ficha: lo que no existe, lo borrado y lo que quien mira no puede ver dan la misma respuesta.
 */
export async function SheetPartContent({
  worldSlug,
  sheetId,
  part,
  partId,
}: {
  worldSlug: string;
  sheetId: string;
  part: "item" | "ability";
  partId: string;
}) {
  if (!z.uuid().safeParse(sheetId).success || !z.uuid().safeParse(partId).success) notFound();
  const world = await getWorldContext(worldSlug);
  if (!world) notFound();
  const viewAs = await getViewAs(world);
  const [sheet, locked, inventory, effects, abilities] = await Promise.all([
    getSheet(sheetId, viewAs?.id),
    getSheetLockedVariables(sheetId, viewAs?.id),
    getSheetInventory(sheetId, viewAs?.id),
    getSheetEffects(sheetId, viewAs?.id),
    part === "ability" ? getSheetAbilities(sheetId, viewAs?.id) : Promise.resolve(null),
  ]);
  if (!sheet || sheet.worldId !== world.id) notFound();
  const isGm = world.myRole === "gm";
  if (sheet.kind === "model" && !isGm) notFound();

  const item = part === "item" ? inventory?.items.find((one) => one.id === partId) : undefined;
  const ability =
    part === "ability" ? abilities?.abilities.find((one) => one.id === partId) : undefined;
  const entry = item ?? ability;
  if (!entry) notFound();

  const canEdit =
    !viewAs && (sheet.viewer === "gm" || sheet.viewer === "owner") && !sheet.mini?.dismissed;
  const gmEditor = isGm && !viewAs;
  // Las páginas no las ve un compañero de partida
  const pageId = sheet.viewer !== "mate" && "pageId" in entry ? entry.pageId : null;
  const linked = entry.description.includes("[[");
  const [blocks, history, audiences, combat, tree] = await Promise.all([
    pageId ? getPageBlocks(pageId, viewAs?.id) : Promise.resolve([]),
    gmEditor && pageId ? getPageHistory(pageId) : Promise.resolve({ hasUnsaved: false }),
    gmEditor && pageId ? getAudienceOptions(world.id) : Promise.resolve(null),
    canEdit && ability ? getWorldCombatSettings(world.id).catch(() => null) : Promise.resolve(null),
    linked ? getWorldTree(world.id, viewAs?.id) : Promise.resolve([]),
  ]);
  const images = await getImageUrls(imageAssetIds(blocks));
  const { variables } = resolveSheetEffects(sheet.fields, locked, effects, inventory?.items ?? []);

  const shared = {
    worldSlug: world.slug,
    sheet,
    canEdit,
    isGm,
    inventory,
    effects,
    page: pageId ? (
      <SheetNotes
        key={pageId}
        worldId={world.id}
        worldSlug={world.slug}
        pageId={pageId}
        blocks={blocks}
        images={images}
        variables={variables}
        mode={canEdit ? (gmEditor ? "gm" : "owner") : "read"}
        audiences={audiences}
        hasUnsaved={history.hasUnsaved}
      />
    ) : null,
  };
  return (
    <TextLinksProvider
      worldSlug={world.slug}
      links={linked ? resolveTextLinks([entry.description], tree, sheet.pageId) : {}}
    >
      {ability && abilities ? (
        <SheetAbilityScreen
          key={partId}
          {...shared}
          abilityId={partId}
          abilities={abilities}
          locked={locked}
          combatEnabled={combat?.system === "rolleandou"}
        />
      ) : (
        <SheetItemScreen key={partId} {...shared} itemId={partId} />
      )}
    </TextLinksProvider>
  );
}
