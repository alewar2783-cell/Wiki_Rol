"use client";

import { type PointerEvent, useEffect, useRef, useState } from "react";
import {
  canPlace,
  cellFromPoint,
  decideCommit,
  dragToRect,
  moveRect,
  resizeRect,
  type Tool,
} from "@/lib/dungeons/editor";
import { roomAt } from "@/lib/dungeons/geometry";
import type { Rect, RoomType } from "@/lib/dungeons/types";

// Los gestos del puntero sobre el plano en modo edición: dibujar una sala o un pasillo, mover una sala,
// cambiarle el tamaño y borrarla. El hook solo calcula (con las cuentas puras de `editor.ts`); lo que se
// guarda lo decide quien lo usa a través de los callbacks.

type Cell = { x: number; y: number };

type Gesture = { pointerId: number } & (
  | { kind: "create"; roomType: RoomType; start: Cell; rect: Rect }
  | { kind: "move"; roomId: string; start: Cell; origin: Rect; rect: Rect; moved: boolean }
  | { kind: "resize"; roomId: string; origin: Rect; rect: Rect }
);

type Options = {
  /** Con `false` el plano no escucha el puntero. */
  active: boolean;
  tool: Tool;
  cols: number;
  rows: number;
  cell: number;
  /** Las salas tal como se ven ahora (con lo optimista aplicado). */
  rooms: (Rect & { id: string })[];
  selectedRoomId: string | null;
  onSelect: (roomId: string | null) => void;
  onCreate: (rect: Rect, roomType: RoomType) => void;
  onChangeRect: (roomId: string, rect: Rect) => void;
  onErase: (roomId: string) => void;
  /** Se soltó sobre un lugar que no se puede (pisa otra sala): no se guarda nada. */
  onReject: () => void;
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function useRoomDrag(options: Options) {
  const [gesture, setGesture] = useState<Gesture | null>(null);
  // El valor de verdad entre eventos seguidos (el estado se actualiza después de pintar)
  const current = useRef<Gesture | null>(null);
  const update = (next: Gesture | null) => {
    current.current = next;
    setGesture(next);
  };

  // Si se apaga el modo edición a mitad de un gesto, el gesto se descarta
  useEffect(() => {
    if (!options.active && current.current) {
      current.current = null;
      setGesture(null);
    }
  }, [options.active]);

  const cellAt = (event: PointerEvent<HTMLElement>): Cell | null => {
    // Se mide el SVG, no el contenedor: el contenedor hace scroll y el plano no
    const svg = event.currentTarget.querySelector("svg");
    if (!svg) return null;
    const box = svg.getBoundingClientRect();
    return cellFromPoint(event.clientX - box.left, event.clientY - box.top, options.cell);
  };

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (!options.active || event.button !== 0 || current.current) return;
    const at = cellAt(event);
    if (!at) return;
    // Un campo del formulario a medio escribir se guarda al perder el foco: se lo suelta antes de que
    // elegir otra sala cambie el formulario (si no, el texto se perdería sin guardarse)
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    const pointerId = event.pointerId;
    const { tool, cols, rows, rooms } = options;
    const inside = at.x >= 0 && at.y >= 0 && at.x < cols && at.y < rows;
    const hit = rooms[roomAt(rooms, at.x, at.y)];

    if (tool === "room" || tool === "corridor") {
      if (!inside) return;
      update({
        pointerId,
        kind: "create",
        roomType: tool === "room" ? "chamber" : "corridor",
        start: at,
        rect: dragToRect(at, at, cols, rows),
      });
    } else if (tool === "select") {
      const selected = rooms.find((room) => room.id === options.selectedRoomId);
      const onHandle = (event.target as Element).closest("[data-resize-handle]");
      if (onHandle && selected) {
        update({
          pointerId,
          kind: "resize",
          roomId: selected.id,
          origin: selected,
          rect: selected,
        });
      } else if (hit) {
        options.onSelect(hit.id);
        update({
          pointerId,
          kind: "move",
          roomId: hit.id,
          start: at,
          origin: hit,
          rect: hit,
          moved: false,
        });
      } else {
        options.onSelect(null);
        return;
      }
    } else if (tool === "erase") {
      if (hit) options.onErase(hit.id);
      return;
    } else {
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const active = current.current;
    if (!active || event.pointerId !== active.pointerId) return;
    const at = cellAt(event);
    if (!at) return;
    const { cols, rows } = options;
    if (active.kind === "create") {
      update({ ...active, rect: dragToRect(active.start, at, cols, rows) });
    } else if (active.kind === "move") {
      const delta = { x: at.x - active.start.x, y: at.y - active.start.y };
      update({
        ...active,
        rect: moveRect(active.origin, delta, cols, rows),
        moved: active.moved || delta.x !== 0 || delta.y !== 0,
      });
    } else {
      const corner = { x: clamp(at.x, 0, cols - 1), y: clamp(at.y, 0, rows - 1) };
      update({ ...active, rect: resizeRect(active.origin, corner) });
    }
  };

  const finish = (event: PointerEvent<HTMLElement>, commit: boolean) => {
    const active = current.current;
    if (!active || event.pointerId !== active.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    update(null);
    if (!commit) return;
    const others = options.rooms.filter(
      (room) => active.kind === "create" || room.id !== active.roomId,
    );
    const original = active.kind === "create" ? null : active.origin;
    const decision = decideCommit(active.rect, original, others, options.cols, options.rows);
    if (decision === "reject") options.onReject();
    else if (decision === "create" && active.kind === "create")
      options.onCreate(active.rect, active.roomType);
    else if (decision === "change" && active.kind !== "create")
      options.onChangeRect(active.roomId, active.rect);
  };

  // Lo que el plano debe mostrar mientras dura el gesto
  const others = gesture
    ? options.rooms.filter((room) => gesture.kind === "create" || room.id !== gesture.roomId)
    : [];
  const ghost = gesture
    ? { rect: gesture.rect, valid: canPlace(gesture.rect, others, options.cols, options.rows) }
    : null;
  const preview =
    gesture && gesture.kind !== "create" ? { roomId: gesture.roomId, rect: gesture.rect } : null;

  return {
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: (event: PointerEvent<HTMLElement>) => finish(event, true),
      onPointerCancel: (event: PointerEvent<HTMLElement>) => finish(event, false),
      onLostPointerCapture: (event: PointerEvent<HTMLElement>) => finish(event, false),
    },
    ghost,
    preview,
  };
}
