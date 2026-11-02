import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { SheetNotes } from "@/components/character-sheet/sheet-notes";
import { SheetScreen } from "@/components/character-sheet/sheet-screen";
import { es } from "@/i18n/es";
import { sheetVariables } from "@/lib/sheets/variables";
import { getImageUrls, imageAssetIds } from "@/server/queries/assets";
import { getPageBlocks } from "@/server/queries/blocks";
import { getSheetInventory } from "@/server/queries/inventory";
import { getAudienceOptions } from "@/server/queries/pages";
import { getPageHistory } from "@/server/queries/save-points";
import { getSheet, getSheetLockedVariables } from "@/server/queries/sheets";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";

export const metadata: Metadata = { title: `${es.sheets.title} — ${es.app.name}` };

// La ficha de un personaje en una partida: la ven su jugador y el GM (y, de los módulos públicos,
// quienes juegan esa partida). "Ver como…" muestra lo que ve ese personaje, sin poder cambiarlo.
export default function SheetPage(props: PageProps<"/w/[worldSlug]/fichas/[sheetId]">) {
  return (
    <Suspense fallback={<p className="text-wiki-muted">{es.panel.loading}</p>}>
      <SheetContent params={props.params} />
    </Suspense>
  );
}

async function SheetContent({
  params,
}: {
  params: Promise<{ worldSlug: string; sheetId: string }>;
}) {
  const { worldSlug, sheetId } = await params;
  if (!z.uuid().safeParse(sheetId).success) notFound();
  const world = await getWorldContext(worldSlug);
  if (!world) notFound();
  const viewAs = await getViewAs(world);
  const [sheet, locked, inventory] = await Promise.all([
    getSheet(sheetId, viewAs?.id),
    getSheetLockedVariables(sheetId, viewAs?.id),
    getSheetInventory(sheetId, viewAs?.id),
  ]);
  if (!sheet || sheet.worldId !== world.id) notFound();

  const isGm = world.myRole === "gm";
  const canEdit = !viewAs && (sheet.viewer === "gm" || sheet.viewer === "owner");
  // Las notas viven en una página que el compañero de partida no ve
  const showNotes = sheet.viewer !== "mate";
  const gmEditor = isGm && !viewAs;
  const [blocks, audiences, history] = await Promise.all([
    showNotes ? getPageBlocks(sheet.pageId, viewAs?.id) : Promise.resolve([]),
    gmEditor ? getAudienceOptions(world.id) : Promise.resolve(null),
    gmEditor ? getPageHistory(sheet.pageId) : Promise.resolve({ hasUnsaved: false }),
  ]);
  const portraitId = sheet.character.portraitAssetId;
  const images = await getImageUrls([
    ...imageAssetIds(blocks),
    ...(portraitId ? [portraitId] : []),
  ]);
  return (
    <SheetScreen
      worldSlug={world.slug}
      sheet={sheet}
      portrait={(portraitId && images[portraitId]) || null}
      locked={locked}
      canEdit={canEdit}
      isGm={isGm}
      journalHref={sheet.viewer === "owner" ? `/w/${world.slug}/diario` : null}
      inventory={inventory}
      itemPanel={null}
      notes={
        showNotes ? (
          <SheetNotes
            worldId={world.id}
            worldSlug={world.slug}
            pageId={sheet.pageId}
            blocks={blocks}
            images={images}
            variables={sheetVariables(sheet.fields, locked)}
            mode={canEdit ? (gmEditor ? "gm" : "owner") : "read"}
            audiences={audiences}
            hasUnsaved={history.hasUnsaved}
          />
        ) : null
      }
    />
  );
}
