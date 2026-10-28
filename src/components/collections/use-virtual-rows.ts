"use client";

import { type RefObject, useEffect, useState } from "react";

/** Filas de más que se dibujan por encima y por debajo de lo que se ve (para que no parpadee). */
const OVERSCAN = 12;

/**
 * Tabla "virtualizada" (DB-07): de cientos de filas solo se dibujan las que caben en la caja
 * que hace scroll (más unas pocas). Todas las filas miden lo mismo (`rowHeight`).
 */
export function useVirtualRows(
  container: RefObject<HTMLElement | null>,
  count: number,
  rowHeight: number,
): { start: number; end: number; total: number } {
  const [view, setView] = useState({ top: 0, height: 600 });

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    const update = () => setView({ top: element.scrollTop, height: element.clientHeight });
    update();
    element.addEventListener("scroll", update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => {
      element.removeEventListener("scroll", update);
      observer.disconnect();
    };
  }, [container]);

  const start = Math.max(0, Math.floor(view.top / rowHeight) - OVERSCAN);
  const end = Math.min(count, Math.ceil((view.top + view.height) / rowHeight) + OVERSCAN);
  return { start, end, total: count * rowHeight };
}
