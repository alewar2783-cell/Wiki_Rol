import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { SheetScreen } from "@/components/character-sheet/sheet-screen";
import { es } from "@/i18n/es";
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
  const [sheet, locked] = await Promise.all([
    getSheet(sheetId, viewAs?.id),
    getSheetLockedVariables(sheetId, viewAs?.id),
  ]);
  if (!sheet || sheet.worldId !== world.id) notFound();

  const isGm = world.myRole === "gm";
  const canEdit = !viewAs && (sheet.viewer === "gm" || sheet.viewer === "owner");
  return (
    <SheetScreen
      worldSlug={world.slug}
      sheet={sheet}
      locked={locked}
      canEdit={canEdit}
      isGm={isGm}
    />
  );
}
