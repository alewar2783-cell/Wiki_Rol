import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { type WorldLink, WorldLinks } from "@/components/world-home/world-links";
import { es } from "@/i18n/es";
import { getWorldCombatSettings } from "@/server/queries/combat";
import { getGmRequests } from "@/server/queries/requests";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";

const t = es.toolsHome;

export const metadata: Metadata = { title: `${t.title} — ${es.app.name}` };

// La pantalla Herramientas: lo que se usa en la mesa mientras se juega (pedido de Tamara, 2026-12-24).
export default function ToolsHomePage(props: PageProps<"/w/[worldSlug]/herramientas">) {
  return (
    <Suspense fallback={<p className="text-wiki-muted">{es.panel.loading}</p>}>
      <ToolsHomeContent params={props.params} />
    </Suspense>
  );
}

async function ToolsHomeContent({ params }: { params: Promise<{ worldSlug: string }> }) {
  const { worldSlug } = await params;
  const world = await getWorldContext(worldSlug);
  if (!world) notFound();
  const editing = world.myRole === "gm" && !(await getViewAs(world));
  const [combat, requests] = await Promise.all([
    getWorldCombatSettings(world.id).catch(() => null),
    editing ? getGmRequests(world.id).catch(() => null) : null,
  ]);
  const root = `/w/${world.slug}`;
  const links: (WorldLink | false)[] = [
    combat?.system === "rolleandou" && {
      id: "combat",
      href: `${root}/combate`,
      title: es.nav.liveCombat,
      note: t.combatNote,
    },
    // El simulador y la música son solo del GM: un jugador no se entera de que existen
    editing &&
      !!combat &&
      combat.system !== "none" && {
        id: "simulator",
        href: `${root}/simulador`,
        title: es.nav.simulator,
        note: t.simulatorNote,
      },
    { id: "dice", href: `${root}/dados`, title: es.nav.dice, note: t.diceNote },
    editing && {
      id: "music",
      href: `${root}/musica`,
      title: es.nav.music,
      note: t.musicNote,
    },
    { id: "roulette", href: `${root}/ruleta`, title: es.nav.roulette, note: t.rouletteNote },
    {
      id: "requests",
      href: `${root}/solicitudes`,
      title: es.nav.requests,
      note: editing
        ? requests
          ? t.pendingNote(requests.filter((one) => one.status === "pending").length)
          : ""
        : t.requestsNote,
    },
  ];
  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-display text-wiki-title text-[34px] leading-[1.1] font-bold">
        {t.title}
      </h1>
      <WorldLinks links={links.filter((one) => one !== false)} />
    </div>
  );
}
