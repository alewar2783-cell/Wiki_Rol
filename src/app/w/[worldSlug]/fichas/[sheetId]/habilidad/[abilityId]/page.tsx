import type { Metadata } from "next";
import { Suspense } from "react";
import { SheetPartContent } from "@/components/character-sheet/sheet-part-content";
import { es } from "@/i18n/es";

export const metadata: Metadata = { title: `${es.panels.kinds.ability} — ${es.app.name}` };

type Props = PageProps<"/w/[worldSlug]/fichas/[sheetId]/habilidad/[abilityId]">;

// Una habilidad de una ficha, solo: se abre al lado de la ficha (components/panels/panel-links.tsx).
export default function SheetAbilityPage(props: Props) {
  return (
    <Suspense fallback={<p className="text-wiki-muted">{es.panel.loading}</p>}>
      <Part params={props.params} />
    </Suspense>
  );
}

async function Part({ params }: { params: Props["params"] }) {
  const { worldSlug, sheetId, abilityId } = await params;
  return (
    <SheetPartContent worldSlug={worldSlug} sheetId={sheetId} part="ability" partId={abilityId} />
  );
}
