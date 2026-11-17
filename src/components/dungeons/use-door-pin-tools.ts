"use client";

import { type PointerEvent, useState } from "react";
import {
  cellFromPoint,
  doorEdgeAt,
  findDoor,
  pinCellAt,
  type Edge,
  type Tool,
} from "@/lib/dungeons/editor";
import { doorIsValid } from "@/lib/dungeons/geometry";
import type { Door, Rect } from "@/lib/dungeons/types";

// Las herramientas Puerta y Pin del modo edición, y los toques sobre un pin de las herramientas Seleccionar y
// Borrar. Es un toque (no un arrastre): el hook solo decide qué se tocó; qué se guarda lo decide quien lo usa.

type Options = {
  /** Con `false` no escucha nada. */
  active: boolean;
  tool: Tool;
  cell: number;
  /** Las salas tal como se ven ahora. */
  rooms: (Rect & { id: string })[];
  doors: Door[];
  /** Un borde válido sin puerta: crear una normal. */
  onDoorCreate: (edge: Edge) => void;
  /** Una puerta existente tocada con la herramienta Puerta: abrir su menú. */
  onDoorOpen: (doorId: string) => void;
  /** Una puerta tocada con Borrar. */
  onDoorErase: (doorId: string) => void;
  /** Una casilla de una sala tocada con la herramienta Pin. */
  onPinNew: (roomId: string, dx: number, dy: number) => void;
  /** Un pin tocado con Seleccionar o Pin: abrirlo para editar. */
  onPinOpen: (pinId: string) => void;
  /** Un pin tocado con Borrar. */
  onPinErase: (pinId: string) => void;
};

const sameEdge = (a: Edge | null, b: Edge | null) =>
  a === b || (a !== null && b !== null && a.x === b.x && a.y === b.y && a.side === b.side);

export function useDoorPinTools(options: Options) {
  const [edge, setEdge] = useState<Edge | null>(null);

  // Punto del plano en píxeles: se mide el SVG, no el contenedor (el contenedor hace scroll y el plano no)
  const pointAt = (event: PointerEvent<HTMLElement>) => {
    const svg = event.currentTarget.querySelector("svg");
    if (!svg) return null;
    const box = svg.getBoundingClientRect();
    return { px: event.clientX - box.left, py: event.clientY - box.top };
  };

  /** `true` si el toque era de estas herramientas (entonces los gestos de salas no lo ven). */
  const onPointerDown = (event: PointerEvent<HTMLElement>): boolean => {
    if (!options.active || event.button !== 0) return false;
    const { tool, cell, rooms, doors } = options;
    const target = event.target as Element;
    const pinId = target.closest("[data-pin-hit]")?.getAttribute("data-pin-hit");
    const doorId = target.closest("[data-door-hit]")?.getAttribute("data-door-hit");
    const onPin = pinId && (tool === "select" || tool === "pin" || tool === "erase") ? pinId : null;
    const consumes = onPin || tool === "door" || tool === "pin" || (tool === "erase" && doorId);
    if (!consumes) return false;
    // Un campo a medio escribir se guarda al perder el foco: se lo suelta antes de cambiar nada
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();

    if (onPin) {
      if (tool === "erase") options.onPinErase(onPin);
      else options.onPinOpen(onPin);
      return true;
    }
    if (tool === "erase") {
      if (doorId) options.onDoorErase(doorId);
      return true;
    }
    const point = pointAt(event);
    if (!point) return true;
    if (tool === "door") {
      if (doorId) {
        options.onDoorOpen(doorId);
        return true;
      }
      const at = doorEdgeAt(point.px, point.py, cell, rooms);
      if (!at) return true;
      const existing = findDoor(doors, at);
      if (existing) options.onDoorOpen(existing.id);
      else options.onDoorCreate(at);
      return true;
    }
    const at = cellFromPoint(point.px, point.py, cell);
    const hit = pinCellAt(rooms, at.x, at.y);
    if (hit) options.onPinNew(hit.roomId, hit.dx, hit.dy);
    return true;
  };

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    if (!options.active || options.tool !== "door") return;
    const point = pointAt(event);
    const next = point ? doorEdgeAt(point.px, point.py, options.cell, options.rooms) : null;
    if (!sameEdge(edge, next)) setEdge(next);
  };

  const onPointerLeave = () => setEdge(null);

  // Si las salas cambiaron bajo el puntero, un borde que dejó de unir dos salas ya no se resalta
  const highlight =
    options.active && options.tool === "door" && edge && doorIsValid(edge, options.rooms)
      ? edge
      : null;

  return { handlers: { onPointerDown, onPointerMove, onPointerLeave }, edgeHighlight: highlight };
}
