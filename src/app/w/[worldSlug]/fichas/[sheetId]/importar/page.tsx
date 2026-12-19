import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { ImportScreen } from "@/components/character-sheet/import/import-screen";
import { es } from "@/i18n/es";
import { importTargets } from "@/lib/sheets/import/build-file";
import { listNotionImports } from "@/server/actions/notion-import";
import { listSheetImports } from "@/server/actions/sheet-import";
import { getSheet } from "@/server/queries/sheets";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";

export const metadata: Metadata = { title: `${es.sheetImport.title} — ${es.app.name}` };

// Importar lo que devolvió la IA: solo la dueña o el dueño de una ficha de personaje. El GM, un
// compañero y «Ver como…» ven lo mismo que si la página no existiera.
export default function ImportPage(props: PageProps<"/w/[worldSlug]/fichas/[sheetId]/importar">) {
  return (
    <Suspense fallback={<p className="text-wiki-muted">{es.panel.loading}</p>}>
      <ImportContent params={props.params} />
    </Suspense>
  );
}

async function ImportContent({
  params,
}: {
  params: Promise<{ worldSlug: string; sheetId: string }>;
}) {
  const { worldSlug, sheetId } = await params;
  if (!z.uuid().safeParse(sheetId).success) notFound();
  const world = await getWorldContext(worldSlug);
  if (!world) notFound();
  if (await getViewAs(world)) notFound();
  const sheet = await getSheet(sheetId);
  if (!sheet || sheet.worldId !== world.id) notFound();
  if (sheet.viewer !== "owner" || sheet.kind !== "character") notFound();
  const [history, notion] = await Promise.all([
    listSheetImports({ worldSlug, sheetId }),
    listNotionImports({ worldSlug, sheetId }),
  ]);
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 p-3 sm:p-4">
      <Link
        href={`/w/${world.slug}/fichas/${sheetId}`}
        className="text-wiki-link text-sm hover:underline"
      >
        {es.sheetImport.back}
      </Link>
      <h1 className="font-display text-xl">{es.sheetImport.title}</h1>
      <ImportScreen
        worldSlug={world.slug}
        worldId={world.id}
        sheetId={sheetId}
        targets={importTargets(sheet.fields)}
        initialHistory={history}
        initialNotion={notion}
      />
    </div>
  );
}
