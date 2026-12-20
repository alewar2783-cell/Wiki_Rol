"use client";

import {
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { type DropTarget, pickDropTarget, type RowBox } from "./drop-target";

// Arrastrar un bloque con el puntero (ratón, dedo o lápiz), sin la API de arrastrar y soltar del
// navegador: esa no funciona con el dedo, no avisa si se suelta entre dos bloques y cada navegador
// la trata distinto. Aquí el destino se calcula siempre por la posición del puntero.

/** Cuánto hay que mover el puntero antes de que cuente como arrastre (un toque abre el menú). */
const START_DISTANCE = 6;
/** Zona (px) cerca del borde de la pantalla donde la página se desplaza sola. */
const SCROLL_EDGE = 72;

const box = (id: string, element: Element): RowBox => {
  const rect = element.getBoundingClientRect();
  return { id, top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right };
};

/** El contenedor con scroll más cercano (o null si se desplaza la ventana entera). */
function scrollParent(element: Element | null): HTMLElement | null {
  for (let node = element?.parentElement ?? null; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if ((overflowY === "auto" || overflowY === "scroll") && node.scrollHeight > node.clientHeight) {
      return node;
    }
  }
  return null;
}

type Session = {
  id: string;
  pointerId: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  active: boolean;
  root: Element;
  row: Element;
  scroller: HTMLElement | null;
  raf: number;
  /** Cada borde solo desplaza la página después de que el puntero haya estado fuera de su franja: así un
   * arrastre que empieza pegado al borde (el asa de un bloque de abajo) no se va solo antes de moverse. */
  armedTop: boolean;
  armedBottom: boolean;
};

export function useBlockDrag(onDrop: (dragId: string, target: DropTarget) => void) {
  const [dragId, setDragId] = useState<string | null>(null);
  const [drop, setDrop] = useState<DropTarget | null>(null);
  const session = useRef<Session | null>(null);
  const dropRef = useRef<DropTarget | null>(null);
  const onDropRef = useRef(onDrop);
  useEffect(() => {
    onDropRef.current = onDrop;
  });
  const cleanup = useRef<(() => void) | null>(null);

  const setTarget = (next: DropTarget | null) => {
    const current = dropRef.current;
    if (current?.id === next?.id && current?.side === next?.side) return;
    dropRef.current = next;
    setDrop(next);
  };

  const locate = (current: Session) => {
    // Las filas de adentro del bloque arrastrado no valen: no se puede meter un bloque en sí mismo
    const rows: RowBox[] = [];
    for (const element of current.root.querySelectorAll("[data-block-row]")) {
      const id = element.getAttribute("data-block-row");
      if (!id || id === current.id || current.row.contains(element)) continue;
      if (!(element as HTMLElement).offsetParent) continue; // oculto (otra página guardada por Next)
      rows.push(box(id, element));
    }
    const empties: RowBox[] = [];
    for (const element of current.root.querySelectorAll("[data-empty-slot]")) {
      const id = element.getAttribute("data-empty-slot");
      if (id && id !== current.id && !current.row.contains(element)) empties.push(box(id, element));
    }
    setTarget(pickDropTarget(rows, empties, current.x, current.y));
  };

  const finish = useCallback((commit: boolean) => {
    const current = session.current;
    cleanup.current?.();
    cleanup.current = null;
    session.current = null;
    if (!current) return;
    cancelAnimationFrame(current.raf);
    const target = dropRef.current;
    dropRef.current = null;
    setDrop(null);
    setDragId(null);
    document.body.classList.remove("wiki-dragging");
    if (current.active) {
      // el clic que sigue a soltar no debe abrir el menú del asa
      const swallow = (event: Event) => event.stopPropagation();
      window.addEventListener("click", swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 0);
      if (commit && target) onDropRef.current(current.id, target);
    }
  }, []);

  // Si el editor desaparece a mitad de un arrastre, se limpian los oyentes
  useEffect(() => () => cleanup.current?.(), []);

  const start = (event: ReactPointerEvent<HTMLElement>, id: string) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (session.current) return;
    const row = event.currentTarget.closest("[data-block-row]");
    const root = event.currentTarget.closest("[data-block-canvas]");
    if (!row || !root) return;
    const current: Session = {
      id,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      x: event.clientX,
      y: event.clientY,
      active: false,
      root,
      row,
      scroller: scrollParent(root),
      raf: 0,
      armedTop: false,
      armedBottom: false,
    };
    session.current = current;

    const tick = () => {
      if (session.current !== current) return;
      const viewTop = current.scroller ? current.scroller.getBoundingClientRect().top : 0;
      const viewBottom = current.scroller
        ? current.scroller.getBoundingClientRect().bottom
        : window.innerHeight;
      const inTop = current.y < viewTop + SCROLL_EDGE;
      const inBottom = current.y > viewBottom - SCROLL_EDGE;
      if (!inTop) current.armedTop = true;
      if (!inBottom) current.armedBottom = true;
      let dy = 0;
      if (inTop && current.armedTop) dy = -Math.ceil((viewTop + SCROLL_EDGE - current.y) / 4);
      else if (inBottom && current.armedBottom)
        dy = Math.ceil((current.y - (viewBottom - SCROLL_EDGE)) / 4);
      if (dy !== 0) {
        if (current.scroller) current.scroller.scrollTop += dy;
        else window.scrollBy(0, dy);
        locate(current);
      }
      current.raf = requestAnimationFrame(tick);
    };

    const onMove = (move: PointerEvent) => {
      if (move.pointerId !== current.pointerId) return;
      current.x = move.clientX;
      current.y = move.clientY;
      if (!current.active) {
        if (Math.hypot(current.x - current.startX, current.y - current.startY) < START_DISTANCE) {
          return;
        }
        current.active = true;
        setDragId(id);
        document.body.classList.add("wiki-dragging");
        navigator.vibrate?.(10);
        current.raf = requestAnimationFrame(tick);
      }
      move.preventDefault();
      locate(current);
    };
    const onUp = (up: PointerEvent) => {
      if (up.pointerId === current.pointerId) finish(true);
    };
    const onCancel = (cancel: PointerEvent) => {
      if (cancel.pointerId === current.pointerId) finish(false);
    };
    const onKey = (key: KeyboardEvent) => {
      if (key.key === "Escape") finish(false);
    };
    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("keydown", onKey);
    cleanup.current = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("keydown", onKey);
    };
  };

  return { dragId, drop, start };
}
