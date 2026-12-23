"use client";

import { useRef, useState } from "react";
import { fitCell, FULLSCREEN_MAX_CELL } from "@/lib/dungeons/player-view";
import type { PlayerDungeon } from "@/lib/dungeons/player-types";
import { PlayerLayoutView } from "./player-layout";
import { useElementSize } from "./use-element-size";
import { useFullscreen } from "./use-fullscreen";
import { usePlayerDungeonLive } from "./use-player-dungeon-live";

// La vista de jugador de una mazmorra: el plano con lo que el GM mostró, en vivo, con pantalla completa para la TV.
// Solo junta el tiempo real (`usePlayerDungeonLive`), la pantalla completa y el zoom «ajustar» con la vista pura.
export function PlayerDungeonView({
  initial,
  initialPartyFloorId,
  worldSlug,
  playthroughId,
}: {
  initial: PlayerDungeon;
  /** En qué piso está el grupo (`undefined` = no se sabe, porque se pidió otro piso). */
  initialPartyFloorId: string | null | undefined;
  worldSlug: string;
  playthroughId: string;
}) {
  const { data, stale, selectFloor } = usePlayerDungeonLive({
    worldSlug,
    dungeonId: initial.dungeon.id,
    playthroughId,
    initial,
    initialPartyFloorId,
  });
  const containerRef = useRef<HTMLDivElement>(null);
  const planRef = useRef<HTMLDivElement>(null);
  const fullscreen = useFullscreen(containerRef);
  const size = useElementSize(planRef);
  const [pendingFloor, setPendingFloor] = useState(false);

  const onSelectFloor = (floorId: string) => {
    setPendingFloor(true);
    void selectFloor(floorId).finally(() => setPendingFloor(false));
  };

  const cell = data
    ? fitCell(
        size.w,
        size.h,
        data.cols,
        data.rows,
        fullscreen.active ? { max: FULLSCREEN_MAX_CELL } : {},
      )
    : 0;

  return (
    <PlayerLayoutView
      name={data?.dungeon.name ?? initial.dungeon.name}
      data={data}
      stale={stale}
      pendingFloor={pendingFloor}
      cell={cell}
      fullscreen={{
        supported: fullscreen.supported,
        active: fullscreen.active,
        onToggle: fullscreen.toggle,
      }}
      onSelectFloor={onSelectFloor}
      containerRef={containerRef}
      planRef={planRef}
    />
  );
}
