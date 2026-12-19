import type { IconComponent } from "@/components/icons/icon";
import { BookOpenTextIcon } from "@/components/icons/book-open-text";
import { CalendarBlankIcon } from "@/components/icons/calendar-blank";
import { CalendarDotsIcon } from "@/components/icons/calendar-dots";
import { CaretDownIcon } from "@/components/icons/caret-down";
import { CastleTurretIcon } from "@/components/icons/castle-turret";
import { ChatTeardropTextIcon } from "@/components/icons/chat-teardrop-text";
import { ClipboardTextIcon } from "@/components/icons/clipboard-text";
import { FileTextIcon } from "@/components/icons/file-text";
import { FolderIcon } from "@/components/icons/folder";
import { GearSixIcon } from "@/components/icons/gear-six";
import { GraphIcon } from "@/components/icons/graph";
import { HouseLineIcon } from "@/components/icons/house-line";
import { MapTrifoldIcon } from "@/components/icons/map-trifold";
import { NotebookIcon } from "@/components/icons/notebook";
import { PackageIcon } from "@/components/icons/package";
import { ScrollIcon } from "@/components/icons/scroll";
import { StarIcon } from "@/components/icons/star";
import { SwordIcon } from "@/components/icons/sword";

import Link from "next/link";
import type { ReactNode } from "react";
import { es } from "@/i18n/es";

type TreeItem = { label: string; kind: "folder" | "page"; depth: number };

// Árbol de ejemplo solo para la vista previa /demo (el árbol real llega en F1.5)
const demoTree: TreeItem[] = [
  { label: "Eldoria", kind: "folder", depth: 0 },
  { label: "Reinos", kind: "folder", depth: 1 },
  { label: "Aldric III", kind: "page", depth: 2 },
  { label: "Ciudad de Varn", kind: "page", depth: 2 },
  { label: "Bestiario", kind: "folder", depth: 1 },
  { label: "Historia", kind: "page", depth: 1 },
];

const sections: {
  label: string;
  icon: IconComponent;
  settings?: true;
  calendar?: true;
  timeline?: true;
  quests?: true;
  sheets?: true;
  catalog?: true;
  maps?: true;
  dungeons?: true;
  simulator?: true;
  graph?: true;
  journal?: true;
  requests?: true;
}[] = [
  { label: es.nav.maps, icon: MapTrifoldIcon, maps: true },
  { label: es.nav.dungeons, icon: CastleTurretIcon, dungeons: true },
  { label: es.nav.simulator, icon: SwordIcon, simulator: true },
  { label: es.nav.calendar, icon: CalendarBlankIcon, calendar: true },
  { label: es.nav.timeline, icon: CalendarDotsIcon, timeline: true },
  { label: es.nav.quests, icon: ScrollIcon, quests: true },
  { label: es.nav.graph, icon: GraphIcon, graph: true },
  { label: es.nav.sheets, icon: ClipboardTextIcon, sheets: true },
  { label: es.nav.catalog, icon: PackageIcon, catalog: true },
  { label: es.nav.journal, icon: NotebookIcon, journal: true },
  { label: es.nav.requests, icon: ChatTeardropTextIcon, requests: true },
  { label: es.nav.settings, icon: GearSixIcon, settings: true },
];

type SidebarProps = {
  /** Dirección de la portada del mundo (/w/slug). */
  worldHref?: string | undefined;
  /** true solo en la vista previa del diseño: muestra un árbol de ejemplo. */
  demo?: boolean | undefined;
  /** El árbol de páginas real del mundo. */
  children?: ReactNode;
  /** Dirección de los ajustes del mundo (solo el GM); sin ella, "Ajustes" sale deshabilitado. */
  settingsHref?: string | undefined;
  /** El calendario del mundo, para todos los miembros; sin ella, "Calendario" sale deshabilitado. */
  calendarHref?: string | undefined;
  /** La línea de tiempo, para todos los miembros; sin ella, sale deshabilitada. */
  timelineHref?: string | undefined;
  /** Las misiones (F11d), para todos los miembros; sin ella, "Misiones" sale deshabilitado. */
  questsHref?: string | undefined;
  /** La lista de fichas (solo el GM); sin ella, "Fichas" no aparece. */
  sheetsHref?: string | undefined;
  /** El catálogo del mundo, para todos los miembros; sin ella, "Catálogo" no aparece. */
  catalogHref?: string | undefined;
  /** Los mapas del mundo, para todos los miembros; sin ella, "Mapas" sale deshabilitado. */
  mapsHref?: string | undefined;
  /** Las mazmorras (el GM, o un jugador solo si ya hay algo visible para su partida); sin ella, "Mazmorras" no aparece. */
  dungeonsHref?: string | undefined;
  /** El simulador de combate (solo el GM, con un sistema de combate); sin ella, no aparece. */
  simulatorHref?: string | undefined;
  /** El grafo de conexiones (F10a), para todos los miembros; sin ella, "Grafo" sale deshabilitado. */
  graphHref?: string | undefined;
  /** "Mi diario" (F6.1, jugadores); sin ella, "Diario" sale deshabilitado. */
  journalHref?: string | undefined;
  /** Solicitudes de conocimiento (F6.3); sin ella, sale deshabilitado. */
  requestsHref?: string | undefined;
  /** true: dentro del cajón del móvil (MobileDrawer) en vez de la columna del escritorio. */
  drawer?: boolean | undefined;
};

// Panel lateral (TREE-03). En escritorio, una columna fija; en el móvil, el cajón del botón ☰.
export function Sidebar({
  worldHref,
  demo = false,
  children,
  settingsHref,
  calendarHref,
  timelineHref,
  questsHref,
  sheetsHref,
  catalogHref,
  mapsHref,
  dungeonsHref,
  simulatorHref,
  graphHref,
  journalHref,
  requestsHref,
  drawer = false,
}: SidebarProps) {
  const Container = drawer ? "div" : "aside";
  return (
    <Container
      aria-label={drawer ? undefined : es.shell.navigation}
      className={
        drawer
          ? "p-3 text-sm"
          : "border-wiki-border bg-wiki-canvas sticky top-14 hidden h-[calc(100vh-3.5rem)] w-[var(--sidebar-width)] shrink-0 overflow-y-auto border-r p-3 text-sm md:block"
      }
    >
      {worldHref && (
        <Link
          href={worldHref}
          className="hover:bg-wiki-panel rounded-wiki mb-3 flex items-center gap-2 px-2 py-1 font-bold"
        >
          <HouseLineIcon size={14} className="text-wiki-accent" /> {es.shell.worldHome}
        </Link>
      )}

      {demo ? (
        <>
          <p className="text-wiki-muted mb-1 flex items-center gap-2 px-2 text-xs tracking-wide uppercase">
            <StarIcon size={12} /> {es.shell.favorites}
          </p>
          <a
            className="hover:bg-wiki-panel rounded-wiki mb-4 flex items-center gap-2 px-2 py-1"
            href="#"
          >
            <BookOpenTextIcon size={14} /> Aldric III
          </a>

          <ul>
            {demoTree.map((item) => (
              <li key={item.label}>
                <a
                  href="#"
                  className="hover:bg-wiki-panel rounded-wiki flex items-center gap-2 py-1 pr-2"
                  style={{ paddingLeft: `${0.5 + item.depth * 1}rem` }}
                >
                  {item.kind === "folder" ? (
                    <>
                      <CaretDownIcon size={14} className="text-wiki-muted" />
                      <FolderIcon size={14} className="text-wiki-accent" />
                    </>
                  ) : (
                    <FileTextIcon size={14} className="text-wiki-muted ml-[18px]" />
                  )}
                  <span className="truncate">{item.label}</span>
                </a>
              </li>
            ))}
          </ul>
        </>
      ) : (
        children
      )}

      <hr className="border-wiki-border my-3" />

      <ul>
        {sections.map(
          ({
            label,
            icon: Icon,
            settings,
            calendar,
            timeline,
            quests,
            sheets,
            catalog,
            maps,
            dungeons,
            simulator,
            graph,
            journal,
            requests,
          }) => {
            if (
              (sheets && !sheetsHref) ||
              (catalog && !catalogHref) ||
              (dungeons && !dungeonsHref) ||
              (simulator && !simulatorHref)
            )
              return null;
            const href = settings
              ? settingsHref
              : calendar
                ? calendarHref
                : timeline
                  ? timelineHref
                  : quests
                    ? questsHref
                    : sheets
                      ? sheetsHref
                      : catalog
                        ? catalogHref
                        : maps
                          ? mapsHref
                          : dungeons
                            ? dungeonsHref
                            : simulator
                              ? simulatorHref
                              : graph
                                ? graphHref
                                : journal
                                  ? journalHref
                                  : requests
                                    ? requestsHref
                                    : undefined;
            return (
              <li key={label}>
                {href ? (
                  <Link
                    href={href}
                    className="hover:bg-wiki-panel rounded-wiki flex items-center gap-2 px-2 py-1"
                  >
                    <Icon size={14} /> {label}
                  </Link>
                ) : (
                  <span className="text-wiki-muted flex cursor-not-allowed items-center gap-2 px-2 py-1 opacity-60">
                    <Icon size={14} /> {label}
                  </span>
                )}
              </li>
            );
          },
        )}
      </ul>
    </Container>
  );
}
