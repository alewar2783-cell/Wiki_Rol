"use client";

import { type PointerEvent, useEffect, useRef, useState } from "react";
import { isNewTokenId, planPoint } from "@/lib/dungeons/play-view";
import { cellAtPoint, dropCell } from "@/lib/dungeons/token-view";
import type { Token } from "@/lib/dungeons/tokens";

// Lo que el puntero hace con las fichas de jugadores en «Dirigir» (herramienta Jugadores): arrastrar una ficha a
// otra casilla y tocar una casilla con un jugador elegido en el panel. El hook solo mide (con las cuentas de
// `token-view`, que se miden de nuevo en CADA evento: el contenedor del plano hace scroll); qué se guarda lo
// decide quien lo usa con `onMove` y `onPlace`.

type Options = {
  /** Con `false` no se arrastra ni se toca nada. */
  active: boolean;
  cell: number;
  cols: number;
  rows: number;
  /** Se soltó una ficha en otra casilla del piso. */
  onMove: (tokenId: string, col: number, row: number) => void;
  /** Se tocó una casilla con un jugador elegido. */
  onPlace: (participationId: string, col: number, row: number) => void;
};

type Tap = { pointerId: number; col: number; row: number };

export function useTokenDrag(options: Options) {
  const { active, cell, cols, rows } = options;
  // El jugador elegido en el panel (su participación)
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Dónde está la ficha mientras se arrastra (píxeles del plano); `null` = quieta
  const [dragging, setDragging] = useState<{ id: string; x: number; y: number } | null>(null);
  const stop = useRef<(() => void) | null>(null);
  const tap = useRef<Tap | null>(null);
  // Las acciones más nuevas: el arrastre termina un rato después de empezar
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });

  // Al dejar la herramienta se suelta al jugador elegido (al volver, hay que elegirlo de nuevo)
  const [wasActive, setWasActive] = useState(active);
  if (wasActive !== active) {
    setWasActive(active);
    if (!active) setSelectedId(null);
  }

  // Escape deja de elegir al jugador
  useEffect(() => {
    if (!active || selectedId === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelectedId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, selectedId]);

  // Si se apaga la herramienta (o se desmonta) a mitad del arrastre, se sueltan los oyentes y la ficha vuelve
  useEffect(() => {
    return () => {
      stop.current?.();
      tap.current = null;
    };
  }, [active]);

  const onTokenPointerDown = (event: PointerEvent<SVGGElement>, token: Token) => {
    if (!active || event.button !== 0 || stop.current || isNewTokenId(token.id)) return;
    const svg = event.currentTarget.ownerSVGElement;
    if (!svg) return;
    // Sin esto el navegador arrastra el texto o la imagen; y el toque no llega al plano (no es «tocar una casilla»)
    event.preventDefault();
    event.stopPropagation();
    // Arrastrar NO elige al jugador (solo lo elige el panel): si no, un toque posterior sobre cualquier sala
    // movería esa ficha y revelaría la sala sin querer
    tap.current = null;
    const pointerId = event.pointerId;
    const at = (move: { clientX: number; clientY: number }) =>
      planPoint(svg.getBoundingClientRect(), move.clientX, move.clientY);
    const onMove = (move: globalThis.PointerEvent) => {
      if (move.pointerId === pointerId) setDragging({ id: token.id, ...at(move) });
    };
    const end = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      stop.current = null;
      setDragging(null);
    };
    const onUp = (up: globalThis.PointerEvent) => {
      if (up.pointerId !== pointerId) return;
      const point = at(up);
      end();
      const now = latest.current;
      const to = dropCell(point.x, point.y, now.cell, now.cols, now.rows, token);
      // Soltar fuera del piso o en la misma casilla no hace nada: la ficha vuelve a donde estaba
      if (to) now.onMove(token.id, to.col, to.row);
    };
    const onCancel = (cancel: globalThis.PointerEvent) => {
      if (cancel.pointerId === pointerId) end();
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    stop.current = end;
    setDragging({ id: token.id, ...at(event) });
  };

  // La casilla bajo el puntero (se mide el SVG, no el contenedor, que hace scroll)
  const cellAt = (event: PointerEvent<HTMLElement>) => {
    const svg = event.currentTarget.querySelector("svg");
    if (!svg) return null;
    const box = svg.getBoundingClientRect();
    const point = planPoint(box, event.clientX, event.clientY);
    return cellAtPoint(point.x, point.y, cell, cols, rows);
  };

  const canvasHandlers = {
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      tap.current = null;
      if (!active || event.button !== 0 || selectedId === null) return;
      const at = cellAt(event);
      if (at) tap.current = { pointerId: event.pointerId, ...at };
    },
    onPointerUp: (event: PointerEvent<HTMLElement>) => {
      const down = tap.current;
      tap.current = null;
      if (!down || selectedId === null || event.pointerId !== down.pointerId) return;
      const at = cellAt(event);
      // Un toque es bajar y soltar en la misma casilla (un arrastre sobre el plano no pone nada)
      if (at && at.col === down.col && at.row === down.row) {
        latest.current.onPlace(selectedId, at.col, at.row);
      }
    },
    onPointerCancel: () => {
      tap.current = null;
    },
  };

  return { selectedId, setSelectedId, dragging, onTokenPointerDown, canvasHandlers };
}
