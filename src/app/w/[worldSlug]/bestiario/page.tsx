import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Bestiary } from "@/components/bestiary/bestiary";
import { es } from "@/i18n/es";
import { esBestiary } from "@/i18n/bestiary";
import { getBestiary } from "@/server/queries/bestiary";
import { getSimulatorUserId, getWorldCombatSettings } from "@/server/queries/combat";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";

export const metadata: Metadata = { title: `${esBestiary.title} — ${es.app.name}` };

// El bestiario por piezas. Solo el GM lo ve (y no en «Ver como…»): para cualquier otra persona es una página que no
// existe, igual que una dirección mal escrita.
export default function BestiaryPage(props: PageProps<"/w/[worldSlug]/bestiario">) {
  return (
    <Suspense fallback={<p className="text-wiki-muted">{es.panel.loading}</p>}>
      <BestiaryContent params={props.params} />
    </Suspense>
  );
}

async function BestiaryContent({ params }: { params: Promise<{ worldSlug: string }> }) {
  const { worldSlug } = await params;
  const world = await getWorldContext(worldSlug);
  if (!world || world.myRole !== "gm" || (await getViewAs(world))) notFound();
  const [userId, settings, { pieces, saved }] = await Promise.all([
    getSimulatorUserId(),
    getWorldCombatSettings(world.id),
    getBestiary(world.id),
  ]);
  if (!userId) notFound();
  return (
    <Bestiary
      worldId={world.id}
      worldSlug={world.slug}
      userId={userId}
      pieces={pieces}
      saved={saved}
      playthroughs={world.playthroughOptions}
      currentPlaythroughId={world.currentPlaythrough?.id ?? null}
      canSimulate={settings.system === "rolleandou"}
    />
  );
}
