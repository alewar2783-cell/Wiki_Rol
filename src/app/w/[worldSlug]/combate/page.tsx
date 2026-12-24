import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LiveCombatDesk } from "@/components/live-combat/gm-screen";
import { CombatModes } from "@/components/live-combat/modes";
import { PlayerCombatScreen } from "@/components/live-combat/player-screen";
import { es } from "@/i18n/es";
import { esLiveCombat } from "@/i18n/live-combat";
import { TABLE_COOKIE } from "@/lib/live-combat/table-cookie";
import { getWorldCombatSettings } from "@/server/queries/combat";
import {
  getCombatDesk,
  getCombatParticipation,
  getPlayerCombat,
} from "@/server/queries/live-combat";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";

export const metadata: Metadata = { title: `${esLiveCombat.title} — ${es.app.name}` };

// Combate en vivo (solo Rolleandou). El GM lleva la pelea; un jugador ve la vista de su personaje y nada más.
// `?sala=<id>` arma la pelea con los enemigos de esa sala de mazmorra (solo lo lee la pantalla del GM).
export default function LiveCombatPage(props: PageProps<"/w/[worldSlug]/combate">) {
  return (
    <Suspense fallback={<p className="text-wiki-muted">{es.panel.loading}</p>}>
      <LiveCombatContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function LiveCombatContent({
  params,
  searchParams,
}: {
  params: Promise<{ worldSlug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { worldSlug } = await params;
  const world = await getWorldContext(worldSlug);
  if (!world) notFound();
  const [settings, viewAs] = await Promise.all([
    getWorldCombatSettings(world.id),
    getViewAs(world),
  ]);
  if (settings.system !== "rolleandou") notFound();

  if (world.myRole === "gm" && !viewAs) {
    const { sala } = await searchParams;
    const desk = await getCombatDesk(world, typeof sala === "string" ? sala : null);
    if (!desk)
      return (
        <div className="flex flex-col gap-3">
          <Empty text={esLiveCombat.setup.noPlaythrough} />
          <CombatModes worldSlug={world.slug} now="fight" />
        </div>
      );
    return (
      <LiveCombatDesk
        key={desk.playthrough.id}
        worldSlug={world.slug}
        desk={desk}
        onTable={(await cookies()).get(TABLE_COOKIE)?.value === "1"}
      />
    );
  }
  const participationId = await getCombatParticipation(world);
  if (!participationId) return <Empty text={esLiveCombat.player.none} />;
  return (
    <PlayerCombatScreen
      key={participationId}
      worldSlug={world.slug}
      participationId={participationId}
      initial={await getPlayerCombat(participationId)}
      readOnly={viewAs !== null}
    />
  );
}

const Empty = ({ text }: { text: string }) => (
  <div>
    <h1 className="text-2xl font-bold">{esLiveCombat.title}</h1>
    <p className="text-wiki-muted mt-2">{text}</p>
  </div>
);
