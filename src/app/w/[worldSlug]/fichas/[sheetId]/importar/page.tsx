import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { ImportScreen } from "@/components/character-sheet/import/import-screen";
import { es } from "@/i18n/es";
import { esNotionImport } from "@/i18n/notion-import";
import { esSheetImport } from "@/i18n/sheet-import";
import { importTargets } from "@/lib/sheets/import/build-file";
import { sheetPath } from "@/lib/sheet-path";
import { listNotionImports } from "@/server/actions/notion-import";
import { listSheetImports } from "@/server/actions/sheet-import";
import { getSheetAbilities } from "@/server/queries/abilities";
import { getSheet } from "@/server/queries/sheets";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";
import { createSupabaseServerClient } from "@/server/supabase";

export const metadata: Metadata = { title: `${esSheetImport.title} — ${es.app.name}` };

// Importar lo que devolvió la IA: la dueña o el dueño de una ficha de personaje; o el GM, mientras el
// personaje no tenga jugador. Un compañero y «Ver como…» ven lo mismo que si la página no existiera.
export default function ImportPage(props: PageProps<"/w/[worldSlug]/fichas/[sheetId]/importar">) {
  return (
    <Suspense fallback={<p className="text-wiki-muted">{es.panel.loading}</p>}>
      <ImportContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function isUnassigned(sheetId: string): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("character_sheets")
    .select(
      "participations!character_sheets_participation_id_world_id_fkey(characters(player_user_id))",
    )
    .eq("id", sheetId)
    .maybeSingle();
  return data?.participations?.characters?.player_user_id === null;
}

async function ImportContent({
  params,
  searchParams,
}: {
  params: Promise<{ worldSlug: string; sheetId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { worldSlug, sheetId } = await params;
  const imagesMode = (await searchParams).imagenes === "1";
  if (!z.uuid().safeParse(sheetId).success) notFound();
  const world = await getWorldContext(worldSlug);
  if (!world) notFound();
  if (await getViewAs(world)) notFound();
  const sheet = await getSheet(sheetId);
  if (!sheet || sheet.worldId !== world.id) notFound();
  if (sheet.kind !== "character") notFound();
  // Su dueño; o el GM, mientras el personaje todavía no tiene jugador
  if (sheet.viewer !== "owner" && !(sheet.viewer === "gm" && (await isUnassigned(sheetId)))) {
    notFound();
  }
  const [history, notion, abilities] = await Promise.all([
    listSheetImports({ worldSlug, sheetId }),
    listNotionImports({ worldSlug, sheetId }),
    getSheetAbilities(sheetId),
  ]);
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 p-3 sm:p-4">
      <Link
        href={sheetPath(world.slug, sheetId)}
        className="text-wiki-link text-sm hover:underline"
      >
        {esSheetImport.back}
      </Link>
      <h1 className="font-display text-xl">
        {imagesMode ? esNotionImport.obsidian.imagesModeTitle : esSheetImport.title}
      </h1>
      {imagesMode && (
        <p className="text-wiki-muted text-sm">{esNotionImport.obsidian.imagesModeSteps}</p>
      )}
      <ImportScreen
        worldSlug={world.slug}
        worldId={world.id}
        sheetId={sheetId}
        targets={importTargets(sheet.fields)}
        initialHistory={history}
        initialNotion={notion}
        abilityNames={(abilities?.abilities ?? []).map((ability) => ability.name)}
        imagesMode={imagesMode}
      />
    </div>
  );
}
