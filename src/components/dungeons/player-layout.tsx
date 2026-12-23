import type { RefObject } from "react";
import { esDungeons } from "@/i18n/dungeons";
import type { PlayerDungeon } from "@/lib/dungeons/player-types";
import { FullscreenButtonView } from "./fullscreen-button";
import { hasVisibleCell } from "./player-calc";
import { PlayerFloorTabs } from "./player-floor-tabs";
import { PlayerGridView } from "./player-grid";
import { PlayerPanelView } from "./player-panel";

// La pantalla de la vista de jugadores, sin estado (se prueba con renderToStaticMarkup): encabezado con pantalla
// completa y pisos, el plano y el panel. En el celular el panel va debajo del plano; en pantalla completa el
// contenedor llena toda la pantalla y el panel pasa a un costado (apaisado) o abajo (vertical), compacto.

type Props = {
  /** El nombre de la mazmorra (siempre se conoce, aunque `data` sea `null`). */
  name: string;
  /** Lo que se ve ahora; `null` = el GM volvió a ocultar todo. */
  data: PlayerDungeon | null;
  stale: boolean;
  /** Se pidió otro piso y todavía no llegó. */
  pendingFloor: boolean;
  /** Lado de casilla ya ajustado al contenedor. */
  cell: number;
  fullscreen: { supported: boolean; active: boolean; onToggle: () => void };
  onSelectFloor: (floorId: string) => void;
  containerRef: RefObject<HTMLDivElement | null>;
  /** El recuadro donde se ajusta el plano (se mide su tamaño). */
  planRef: RefObject<HTMLDivElement | null>;
};

export function PlayerLayoutView({
  name,
  data,
  stale,
  pendingFloor,
  cell,
  fullscreen,
  onSelectFloor,
  containerRef,
  planRef,
}: Props) {
  const full = fullscreen.active;
  const shown = data !== null && hasVisibleCell(data.visible) ? data : null;
  return (
    <div
      ref={containerRef}
      data-fullscreen={full ? "true" : undefined}
      className={
        full
          ? "bg-wiki-bg text-wiki-text flex h-screen w-screen flex-col gap-2 p-2"
          : "flex min-w-0 flex-col gap-3"
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className={`font-bold break-words ${full ? "text-lg" : "text-2xl"}`}>{name}</h1>
        <FullscreenButtonView
          supported={fullscreen.supported}
          active={fullscreen.active}
          onToggle={fullscreen.onToggle}
        />
      </div>
      {data && (
        <PlayerFloorTabs floors={data.floors} currentId={data.floorId} onSelect={onSelectFloor} />
      )}
      {stale && (
        <p role="status" className="border-wiki-warning rounded-wiki border px-3 py-1 text-sm">
          {esDungeons.player.offline}
        </p>
      )}
      {pendingFloor && (
        <p role="status" className="text-wiki-muted text-sm">
          {esDungeons.player.loadingFloor}
        </p>
      )}
      <div
        className={
          full
            ? "flex min-h-0 flex-1 gap-2 portrait:flex-col landscape:flex-row"
            : "flex min-w-0 flex-col gap-4 pane-lg:flex-row"
        }
      >
        <div
          ref={planRef}
          aria-busy={pendingFloor}
          className={`flex min-w-0 overflow-auto ${
            full ? "min-h-0 flex-1" : "h-[60vh] min-h-64 pane-lg:flex-1"
          }`}
        >
          <div className="m-auto w-fit">
            {shown ? (
              <PlayerGridView data={shown} cell={cell} />
            ) : (
              <p className="text-wiki-muted p-4 text-center">{esDungeons.player.nothingYet}</p>
            )}
          </div>
        </div>
        {shown && (
          <div
            className={
              full
                ? "min-h-0 overflow-auto portrait:max-h-[32vh] landscape:w-80"
                : "min-w-0 pane-lg:w-80 pane-lg:shrink-0"
            }
          >
            <PlayerPanelView data={shown} compact={full} />
          </div>
        )}
      </div>
    </div>
  );
}
