"use client";

import { type KeyboardEvent, type PointerEvent, useCallback, useSyncExternalStore } from "react";
import { es } from "@/i18n/es";
import {
  type ColumnWidths,
  columnsStorageKey,
  MAX_COLUMN,
  MIN_COLUMN,
  readColumns,
  setColumn,
} from "@/lib/sheets/column-widths";

// El ancho de cada columna de la tabla de objetos: se arrastra la línea, o con las flechas. Se
// recuerda por ficha, en este dispositivo; doble clic (o Inicio) vuelve al ancho de siempre.

const EVENT = "wiki-sheet-columns-changed";

function readStored(sheetId: string): string | null {
  try {
    return localStorage.getItem(columnsStorageKey(sheetId));
  } catch {
    return null;
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useColumnWidths(sheetId: string) {
  const raw = useSyncExternalStore(
    subscribe,
    () => readStored(sheetId),
    () => null,
  );
  const resize = useCallback(
    (column: string, width: number | null) => {
      try {
        const next = setColumn(readColumns(readStored(sheetId)), column, width);
        localStorage.setItem(columnsStorageKey(sheetId), JSON.stringify(next));
      } catch {
        // sin almacenamiento no hay memoria
      }
      window.dispatchEvent(new Event(EVENT));
    },
    [sheetId],
  );
  const widths: ColumnWidths = readColumns(raw);
  return { widths, resize };
}

/** La línea de la derecha de un encabezado: se arrastra para cambiar el ancho de su columna. */
export function ColumnGrip({
  column,
  label,
  resize,
}: {
  column: string;
  label: string;
  resize: (column: string, width: number | null) => void;
}) {
  const widthOf = (grip: HTMLElement) => grip.parentElement?.offsetWidth ?? 0;
  const onPointerDown = (event: PointerEvent<HTMLSpanElement>) => {
    event.preventDefault();
    const grip = event.currentTarget;
    const start = event.clientX;
    const width = widthOf(grip);
    grip.setPointerCapture(event.pointerId);
    const move = (next: globalThis.PointerEvent) => resize(column, width + next.clientX - start);
    const stop = () => {
      grip.removeEventListener("pointermove", move);
      grip.removeEventListener("pointerup", stop);
      grip.removeEventListener("pointercancel", stop);
    };
    grip.addEventListener("pointermove", move);
    grip.addEventListener("pointerup", stop);
    grip.addEventListener("pointercancel", stop);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLSpanElement>) => {
    if (event.key === "ArrowLeft") resize(column, widthOf(event.currentTarget) - 16);
    else if (event.key === "ArrowRight") resize(column, widthOf(event.currentTarget) + 16);
    else if (event.key === "Home") resize(column, null);
    else return;
    event.preventDefault();
  };
  return (
    <span
      role="separator"
      // El ancho de ahora, para el lector de pantalla: de entrada lo decide la tabla, así que se mide
      ref={(grip) => grip?.setAttribute("aria-valuenow", `${widthOf(grip)}`)}
      aria-valuemin={MIN_COLUMN}
      aria-valuemax={MAX_COLUMN}
      aria-orientation="vertical"
      aria-label={es.inventory.resizeColumn(label)}
      title={es.inventory.resizeColumn(label)}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onDoubleClick={() => resize(column, null)}
      onKeyDown={onKeyDown}
      className="after:bg-wiki-line hover:after:bg-wiki-accent focus-visible:after:bg-wiki-accent absolute inset-y-1 -right-1 z-[1] w-2 cursor-col-resize touch-none after:absolute after:inset-y-0 after:left-1/2 after:w-px"
    />
  );
}
