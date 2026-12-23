import type { Metadata } from "next";
import { Suspense } from "react";
import { AddressResult } from "@/components/addresses/address-result";
import { es } from "@/i18n/es";
import { sheetPath } from "@/lib/sheet-path";
import { findSheets } from "@/server/queries/addresses";

export const metadata: Metadata = { title: `${es.sheets.title} — ${es.app.name}` };

type Props = PageProps<"/w/[worldSlug]/fichas/[sheetId]/[characterName]">;

// La dirección linda de una ficha: /fichas/los-lobos/lyra. El primer tramo comparte carpeta con el código de
// /fichas/<id>/importar: por eso se llama `sheetId`, aunque acá es la partida. «importar» nunca llega a esta pantalla.
export default function SheetAddressPage(props: Props) {
  return (
    <Suspense fallback={<p className="text-wiki-muted">{es.panel.loading}</p>}>
      <SheetAddress params={props.params} />
    </Suspense>
  );
}

async function SheetAddress({ params }: { params: Props["params"] }) {
  const { worldSlug, sheetId: playthrough, characterName } = await params;
  const matches = await findSheets(worldSlug, playthrough, characterName);
  return <AddressResult matches={matches} hrefOf={(one) => sheetPath(worldSlug, one.id)} />;
}
