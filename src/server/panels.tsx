import "server-only";
import type { ReactNode } from "react";
import AuditPage from "@/app/w/[worldSlug]/auditoria/page";
import BestiaryPage from "@/app/w/[worldSlug]/bestiario/page";
import CalendarsPage from "@/app/w/[worldSlug]/ajustes/calendarios/page";
import SettingsPage from "@/app/w/[worldSlug]/ajustes/page";
import CalendarPage from "@/app/w/[worldSlug]/calendario/page";
import ChestPage from "@/app/w/[worldSlug]/cofre/page";
import CatalogPage from "@/app/w/[worldSlug]/catalogo/page";
import WikiHomePage from "@/app/w/[worldSlug]/wiki/page";
import JournalPage from "@/app/w/[worldSlug]/diario/page";
import SheetAddressPage from "@/app/w/[worldSlug]/fichas/[sheetId]/[characterName]/page";
import SheetPage from "@/app/w/[worldSlug]/fichas/[sheetId]/page";
import SheetAbilityPage from "@/app/w/[worldSlug]/fichas/[sheetId]/habilidad/[abilityId]/page";
import SheetItemPage from "@/app/w/[worldSlug]/fichas/[sheetId]/objeto/[itemId]/page";
import SheetsPage from "@/app/w/[worldSlug]/fichas/page";
import GraphPage from "@/app/w/[worldSlug]/grafo/page";
import TimelinePage from "@/app/w/[worldSlug]/linea/page";
import DicePage from "@/app/w/[worldSlug]/dados/page";
import ToolsHomePage from "@/app/w/[worldSlug]/herramientas/page";
import WorldHomePage from "@/app/w/[worldSlug]/mundo/page";
import PeoplePage from "@/app/w/[worldSlug]/personajes/page";
import MapPage from "@/app/w/[worldSlug]/mapas/[mapId]/page";
import MapsPage from "@/app/w/[worldSlug]/mapas/page";
import LiveCombatPage from "@/app/w/[worldSlug]/combate/page";
import MusicPage from "@/app/w/[worldSlug]/musica/page";
import RoulettePage from "@/app/w/[worldSlug]/ruleta/page";
import DungeonPage from "@/app/w/[worldSlug]/mazmorras/[dungeonId]/page";
import DungeonsPage from "@/app/w/[worldSlug]/mazmorras/page";
import QuestsPage from "@/app/w/[worldSlug]/misiones/page";
import PageAddressPage from "@/app/w/[worldSlug]/p/[pageId]/[title]/page";
import WikiPage from "@/app/w/[worldSlug]/p/[pageId]/page";
import TrashPage from "@/app/w/[worldSlug]/papelera/page";
import SessionPage from "@/app/w/[worldSlug]/sesiones/[sessionId]/page";
import SimulatorPage from "@/app/w/[worldSlug]/simulador/page";
import RequestPage from "@/app/w/[worldSlug]/solicitudes/[requestId]/page";
import RequestsPage from "@/app/w/[worldSlug]/solicitudes/page";
import type { PanelRoute } from "@/lib/panels/routes";

/** La pantalla de una dirección, como elemento: exactamente la misma que dibuja el router cuando es la principal. */
export function panelElement(worldSlug: string, route: PanelRoute): ReactNode {
  const id = route.id ?? "";
  const withParams = <T extends object>(extra: T) => ({
    params: Promise.resolve({ worldSlug, ...extra }),
    searchParams: Promise.resolve(route.query),
  });
  const world = withParams({});
  switch (route.kind) {
    case "home":
      return null;
    case "page":
      if (route.named?.length === 2) {
        const [pageId, title] = route.named;
        return <PageAddressPage {...withParams({ pageId, title })} />;
      }
      return <WikiPage {...withParams({ pageId: route.named?.[0] ?? id })} />;
    case "sheet":
      if (route.named?.length === 2) {
        const [sheetId, characterName] = route.named;
        return <SheetAddressPage {...withParams({ sheetId, characterName })} />;
      }
      return <SheetPage {...withParams({ sheetId: id })} />;
    case "item":
      return <SheetItemPage {...withParams({ sheetId: id, itemId: route.part ?? "" })} />;
    case "ability":
      return <SheetAbilityPage {...withParams({ sheetId: id, abilityId: route.part ?? "" })} />;
    case "sheets":
      return <SheetsPage {...world} />;
    case "map":
      return <MapPage {...withParams({ mapId: id })} />;
    case "maps":
      return <MapsPage {...world} />;
    case "dungeon":
      return <DungeonPage {...withParams({ dungeonId: id })} />;
    case "dungeons":
      return <DungeonsPage {...world} />;
    case "calendar":
      return <CalendarPage {...world} />;
    case "timeline":
      return <TimelinePage {...world} />;
    case "quests":
      return <QuestsPage {...world} />;
    case "graph":
      return <GraphPage {...world} />;
    case "wiki":
      return <WikiHomePage {...world} />;
    case "people":
      return <PeoplePage {...world} />;
    case "tools":
      return <ToolsHomePage {...world} />;
    case "dice":
      return <DicePage />;
    case "world":
      return <WorldHomePage {...world} />;
    case "catalog":
      return <CatalogPage {...world} />;
    case "journal":
      return <JournalPage {...world} />;
    case "requests":
      return <RequestsPage {...world} />;
    case "request":
      return <RequestPage {...withParams({ requestId: id })} />;
    case "session":
      return <SessionPage {...withParams({ sessionId: id })} />;
    case "simulator":
      return <SimulatorPage {...world} />;
    case "combat":
      return <LiveCombatPage {...world} />;
    case "chest":
      return <ChestPage {...world} />;
    case "music":
      return <MusicPage {...world} />;
    case "roulette":
      return <RoulettePage {...world} />;
    case "bestiary":
      return <BestiaryPage {...world} />;
    case "settings":
      return <SettingsPage {...world} />;
    case "calendars":
      return <CalendarsPage {...world} />;
    case "trash":
      return <TrashPage {...world} />;
    case "audit":
      return <AuditPage {...world} />;
  }
}
