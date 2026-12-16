import type { ReactNode } from "react";
import { MobileDrawer } from "./mobile-drawer";
import { MobileNav } from "./mobile-nav";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";

type AppShellProps = {
  children: ReactNode;
  /** Si se indica, estamos dentro de un mundo: se muestran el árbol y la navegación de sesión. */
  worldName?: string;
  /** Dirección de la portada del mundo (/w/slug). */
  worldHref?: string;
  /** Identificador del mundo en la URL (para el buscador). */
  worldSlug?: string;
  /** Solo para la vista previa del diseño: datos de ejemplo en el árbol y la barra. */
  demo?: boolean;
  /** Contenido extra en la barra superior (p. ej. el selector de participación activa). */
  topbarExtra?: ReactNode;
  /** Contenido del panel lateral (el árbol de páginas del mundo). */
  sidebarContent?: ReactNode;
  /** Dirección de los ajustes del mundo (solo el GM). */
  settingsHref?: string | undefined;
  /** El calendario del mundo, para todos los miembros (las lunas secretas las filtra la base). */
  calendarHref?: string | undefined;
  /** La línea de tiempo del mundo, para todos los miembros (el contenido lo filtra la base). */
  timelineHref?: string | undefined;
  /** Las misiones (F11d), para todos los miembros (el contenido lo filtra la base). */
  questsHref?: string | undefined;
  /** La lista de fichas del mundo (solo el GM). */
  sheetsHref?: string | undefined;
  /** El catálogo del mundo, para todos los miembros. */
  catalogHref?: string | undefined;
  /** Los mapas del mundo, para todos los miembros (el contenido lo filtra RLS). */
  mapsHref?: string | undefined;
  /** Las mazmorras (el GM, o un jugador solo si ya hay algo visible para su partida). */
  dungeonsHref?: string | undefined;
  /** El simulador de combate (solo el GM, con un sistema de combate). */
  simulatorHref?: string | undefined;
  /** El grafo de conexiones (F10a), para todos los miembros (el contenido lo filtra la base). */
  graphHref?: string | undefined;
  /** La ficha de partida del personaje activo (F5.5), si tiene. */
  sheetHref?: string | undefined;
  /** "Mi diario" (F6.1), para los jugadores. */
  journalHref?: string | undefined;
  /** Solicitudes de conocimiento (F6.3). */
  requestsHref?: string | undefined;
};

// Estructura general de la app (DESIGN §1):
// barra superior · panel lateral (escritorio) · contenido · navegación inferior (móvil).
export function AppShell({
  children,
  worldName,
  worldHref,
  worldSlug,
  demo = false,
  topbarExtra,
  sidebarContent,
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
  sheetHref,
  journalHref,
  requestsHref,
}: AppShellProps) {
  const insideWorld = worldName !== undefined;

  return (
    <div className="flex min-h-screen flex-col">
      <Topbar
        worldName={worldName}
        worldHref={worldHref}
        worldSlug={worldSlug}
        demo={demo}
        extra={topbarExtra}
        sheetHref={sheetHref}
        journalHref={journalHref}
      />
      <div className="flex flex-1">
        {insideWorld && (
          <Sidebar
            worldHref={worldHref}
            demo={demo}
            settingsHref={settingsHref}
            calendarHref={calendarHref}
            timelineHref={timelineHref}
            questsHref={questsHref}
            sheetsHref={sheetsHref}
            catalogHref={catalogHref}
            mapsHref={mapsHref}
            dungeonsHref={dungeonsHref}
            simulatorHref={simulatorHref}
            graphHref={graphHref}
            journalHref={journalHref}
            requestsHref={requestsHref}
          >
            {sidebarContent}
          </Sidebar>
        )}
        {/* pb-24 en móvil: deja sitio para la navegación inferior */}
        <main
          className={`min-w-0 flex-1 px-4 pt-6 md:px-8 md:pb-10 ${insideWorld ? "pb-24" : "pb-10"}`}
        >
          {children}
        </main>
      </div>
      {insideWorld && (
        <MobileDrawer>
          <Sidebar
            drawer
            worldHref={worldHref}
            demo={demo}
            settingsHref={settingsHref}
            calendarHref={calendarHref}
            timelineHref={timelineHref}
            questsHref={questsHref}
            sheetsHref={sheetsHref}
            catalogHref={catalogHref}
            mapsHref={mapsHref}
            dungeonsHref={dungeonsHref}
            simulatorHref={simulatorHref}
            graphHref={graphHref}
            journalHref={journalHref}
            requestsHref={requestsHref}
          >
            {sidebarContent}
          </Sidebar>
        </MobileDrawer>
      )}
      {insideWorld && (
        <MobileNav worldHref={worldHref} sheetHref={sheetHref} journalHref={journalHref} />
      )}
    </div>
  );
}
