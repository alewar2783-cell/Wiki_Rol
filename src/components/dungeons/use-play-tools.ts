"use client";

import { type PointerEvent, useEffect, useRef, useState } from "react";
import { planPoint, roomIdAtPoint } from "@/lib/dungeons/play-view";
import type { Rect } from "@/lib/dungeons/types";
import type { PlayTool } from "./play-toolbar";

// Las herramientas del modo «Dirigir»: cuál está elegida y el arrastre de la ficha del grupo hacia una sala.
// El hook solo mide (con las cuentas de `editor.ts`); qué se guarda lo decide quien lo usa con `onDrop`.

type Options = {
  /** Con `false` no se puede arrastrar nada. */
  active: boolean;
  floorId: string;
  cell: number;
  /** Las salas del piso tal como se ven ahora. */
  rooms: (Rect & { id: string })[];
  /** Se soltó la ficha sobre una sala. */
  onDrop: (roomId: string) => void;
};

export function usePlayTools({ active, floorId, cell, rooms, onDrop }: Options) {
  // «Dirigir» arranca siempre en «Mirar» (y al salir vuelve ahí): un toque de más no cambia nada
  const [tool, setTool] = useState<PlayTool>("look");
  const [shownFloorId, setShownFloorId] = useState(floorId);
  if (!active && tool !== "look") setTool("look");
  if (shownFloorId !== floorId) {
    setShownFloorId(floorId);
    // «Revelar tocando» se activó mirando otro piso: en este hay que volver a pedirlo
    if (tool === "reveal") setTool("look");
  }
  // Dónde está la ficha mientras se arrastra (píxeles del plano); `null` = quieta en su sala
  const [partyAt, setPartyAt] = useState<{ x: number; y: number } | null>(null);
  const stop = useRef<(() => void) | null>(null);

  // Si se apaga el modo (o se desmonta) a mitad del arrastre, se sueltan los oyentes y la ficha vuelve a su sala
  useEffect(() => () => stop.current?.(), [active]);

  const onPartyPointerDown = (event: PointerEvent<SVGGElement>) => {
    if (!active || event.button !== 0 || stop.current) return;
    const svg = event.currentTarget.ownerSVGElement;
    if (!svg) return;
    // Sin esto el navegador arrastra el texto o la imagen en vez de mover la ficha
    event.preventDefault();
    const pointerId = event.pointerId;
    // Se mide el SVG en CADA evento: el contenedor del plano hace scroll (como en `use-room-drag`)
    const at = (move: { clientX: number; clientY: number }) =>
      planPoint(svg.getBoundingClientRect(), move.clientX, move.clientY);
    const onMove = (move: globalThis.PointerEvent) => {
      if (move.pointerId === pointerId) setPartyAt(at(move));
    };
    const end = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      stop.current = null;
      setPartyAt(null);
    };
    const onUp = (up: globalThis.PointerEvent) => {
      if (up.pointerId !== pointerId) return;
      const point = at(up);
      end();
      const roomId = roomIdAtPoint(rooms, point.x, point.y, cell);
      // Soltar fuera de toda sala no hace nada: la ficha vuelve a donde estaba
      if (roomId) onDrop(roomId);
    };
    const onCancel = (cancel: globalThis.PointerEvent) => {
      if (cancel.pointerId === pointerId) end();
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    stop.current = end;
    setPartyAt(at(event));
  };

  return { tool, setTool, partyAt, onPartyPointerDown };
}
