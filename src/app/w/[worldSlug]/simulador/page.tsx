import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Simulator } from "@/components/combat/simulator";
import { CombatModes } from "@/components/live-combat/modes";
import { es } from "@/i18n/es";
import { esCombat } from "@/i18n/combat";
import {
  getCatalogCombatAbilities,
  getCombatRoster,
  getSimulatorUserId,
  getWorldCombatSettings,
} from "@/server/queries/combat";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";

export const metadata: Metadata = { title: `${esCombat.setup.title} — ${es.app.name}` };

// La mitad «Simulador» de Combate: probar peleas sin tocar la partida (la otra es /combate). Solo el GM lo ve (y no en «Ver como…»), y solo si el mundo tiene el sistema Rolleandou:
// para cualquier otra persona es una página que no existe.
export default function SimulatorPage(props: PageProps<"/w/[worldSlug]/simulador">) {
  return (
    <Suspense fallback={<p className="text-wiki-muted">{es.panel.loading}</p>}>
      <SimulatorContent params={props.params} />
    </Suspense>
  );
}

async function SimulatorContent({ params }: { params: Promise<{ worldSlug: string }> }) {
  const { worldSlug } = await params;
  const world = await getWorldContext(worldSlug);
  if (!world || world.myRole !== "gm" || (await getViewAs(world))) notFound();
  const settings = await getWorldCombatSettings(world.id);
  if (settings.system !== "rolleandou") notFound();
  const [userId, roster, catalog] = await Promise.all([
    getSimulatorUserId(),
    getCombatRoster(world.id),
    getCatalogCombatAbilities(world.id),
  ]);
  if (!userId) notFound();

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">{esCombat.setup.title}</h1>
      <CombatModes worldSlug={world.slug} now="try" />
      <p className="text-wiki-muted text-sm">
        {esCombat.setup.system(esCombat.settings.rolleandou)} · {esCombat.setup.intro}
      </p>
      <Simulator
        worldSlug={world.slug}
        worldId={world.id}
        userId={userId}
        roster={roster}
        catalog={catalog.abilities}
        catalogWarnings={catalog.warnings}
      />
    </div>
  );
}
