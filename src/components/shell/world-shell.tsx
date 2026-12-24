import type { ReactNode } from "react";
import { AppearanceApplier } from "@/components/profile/appearance";
import { Dock } from "@/components/dice/dock";
import { ListPanel, type ListPanelProps } from "@/components/panels/list-panel";
import { MusicBar } from "@/components/music/lazy-music-bar";
import { PanelArea } from "@/components/panels/panel-area";
import { WorkspaceProvider } from "@/components/panels/workspace";
import { SearchDialog } from "@/components/search/search-dialog";
import { es } from "@/i18n/es";
import type { Card, Section } from "@/lib/panels/cards";
import { MobileHeader, MobileNav } from "./mobile-bars";
import { WorldBar, type WorldBarProps } from "./world-bar";

type Props = {
  world: { slug: string; name: string; isGm: boolean; userId: string };
  /** Cambia cada vez que el servidor vuelve a dibujar el marco. */
  stamp: string;
  /** Cómo se está mirando el mundo: el menú que llega aparte tiene que ser de esta misma mirada. */
  menuKey: string;
  cards: Card[];
  sections: Section[];
  list: ListPanelProps;
  bar: WorldBarProps;
  dice: {
    playthroughId: string | null;
    rollingAs: string | null;
    blockedReason: string | null;
    key: string;
  };
  banner: ReactNode;
  children: ReactNode;
};

/**
 * El marco de un mundo: barra arriba, la lista a la izquierda, los paneles en el centro y los dados a la derecha. Ocupa justo
 * la pantalla y cada parte se desplaza por su cuenta. En el celular queda un panel por vez y lo demás sube desde abajo.
 */
export function WorldShell({
  world,
  stamp,
  menuKey,
  cards,
  sections,
  list,
  bar,
  dice,
  banner,
  children,
}: Props) {
  const { key: diceKey, ...diceProps } = dice;
  return (
    <WorkspaceProvider
      worldSlug={world.slug}
      worldName={world.name}
      isGm={world.isGm}
      userId={world.userId}
      viewingAs={bar.viewAsActive}
      stamp={stamp}
      menuKey={menuKey}
      sections={sections}
      cards={cards}
    >
      <div
        className="flex flex-col overflow-hidden text-[15px]"
        // El tamaño de la interfaz (perfil) es un zoom del marco; la altura se compensa para seguir ocupando la pantalla
        style={{ height: "calc(100dvh / var(--ui-zoom, 1))", zoom: "var(--ui-zoom, 1)" }}
      >
        <AppearanceApplier />
        {/* Con el teclado, para no pasar por la barra y toda la lista de páginas */}
        <a
          href="#contenido"
          className="btn btn-primary sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-3.5! focus:py-2!"
        >
          {es.shell.skipToContent}
        </a>
        <WorldBar {...bar} />
        <MobileHeader context={bar.context} />
        <div className="flex min-h-0 flex-1 md:gap-2 md:px-2 md:pb-2">
          <ListPanel {...list} />
          <PanelArea banner={banner} create={list.create}>
            {children}
          </PanelArea>
          {/* Al cambiar de partida (o de personaje) los dados empiezan de cero con su registro */}
          <Dock key={diceKey} worldSlug={world.slug} isGm={world.isGm} {...diceProps} />
        </div>
        {world.isGm && <MusicBar worldSlug={world.slug} userId={world.userId} />}
        <MobileNav {...bar} />
        <SearchDialog worldSlug={world.slug} worldName={world.name} />
      </div>
    </WorkspaceProvider>
  );
}
