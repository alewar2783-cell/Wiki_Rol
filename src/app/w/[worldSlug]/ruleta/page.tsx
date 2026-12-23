import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { RouletteDeskScreen } from "@/components/roulette/gm-screen";
import { PlayerRouletteScreen } from "@/components/roulette/player-screen";
import { es } from "@/i18n/es";
import { esRoulette } from "@/i18n/roulette";
import { getCombatParticipation } from "@/server/queries/live-combat";
import { getPlayerRoulette, getRouletteDesk } from "@/server/queries/roulette";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";

export const metadata: Metadata = { title: `${esRoulette.title} — ${es.app.name}` };

// La Ruleta de habilidades. El GM tiene el catálogo y la bolsa; un jugador ve la vista de su personaje y nada más.
export default function RoulettePage(props: PageProps<"/w/[worldSlug]/ruleta">) {
  return (
    <Suspense fallback={<p className="text-wiki-muted">{es.panel.loading}</p>}>
      <RouletteContent params={props.params} />
    </Suspense>
  );
}

async function RouletteContent({ params }: { params: Promise<{ worldSlug: string }> }) {
  const { worldSlug } = await params;
  const world = await getWorldContext(worldSlug);
  if (!world) notFound();
  const viewAs = await getViewAs(world);
  if (world.myRole === "gm" && !viewAs) {
    const desk = await getRouletteDesk(world);
    if (!desk) return <Empty text={esRoulette.noPlaythrough} />;
    return <RouletteDeskScreen key={desk.playthrough.id} worldSlug={world.slug} desk={desk} />;
  }
  const participationId = await getCombatParticipation(world);
  if (!participationId) return <Empty text={esRoulette.noCharacter} />;
  return (
    <PlayerRouletteScreen
      key={participationId}
      worldSlug={world.slug}
      participationId={participationId}
      initial={await getPlayerRoulette(participationId)}
      readOnly={viewAs !== null}
    />
  );
}

const Empty = ({ text }: { text: string }) => (
  <div>
    <h1 className="text-2xl font-bold">{esRoulette.title}</h1>
    <p className="text-wiki-muted mt-2">{text}</p>
  </div>
);
