import type { Metadata } from "next";
import { Suspense } from "react";
import { PageAddress } from "@/components/addresses/page-address";
import { es } from "@/i18n/es";

export const metadata: Metadata = { title: es.app.name };

type Props = PageProps<"/w/[worldSlug]/p/[pageId]/[title]">;

// La dirección linda de una página de una campaña o partida: /p/los-lobos/la-cueva. El primer tramo comparte carpeta con
// /p/<código>: por eso se llama `pageId`, aunque acá es la campaña o la partida.
export default function PageAddressPage(props: Props) {
  return (
    <Suspense fallback={<p className="text-wiki-muted">{es.panel.loading}</p>}>
      <ScopedAddress params={props.params} />
    </Suspense>
  );
}

async function ScopedAddress({ params }: { params: Props["params"] }) {
  const { worldSlug, pageId: scope, title } = await params;
  return <PageAddress worldSlug={worldSlug} scope={scope} title={title} />;
}
