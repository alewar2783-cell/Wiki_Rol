"use client";

import { useRouter } from "@/components/panels/panel-context";
import { type PointerEvent, useEffect, useRef, useState } from "react";
import { esDungeons } from "@/i18n/dungeons";
import { cellFromPoint } from "@/lib/dungeons/editor";
import {
  canUndoPaint,
  clearPaint,
  commitStroke,
  fogEditFrom,
  hasPaint,
  newFogEdit,
  reconcileEdits,
  restorePaint,
  saveFailed,
  saveSucceeded,
  undoPaint,
  wipePaint,
  type FogEdit,
} from "@/lib/dungeons/fog-edit";
import { gestureRect, moveGesture, startGesture, type Gesture } from "@/lib/dungeons/fog-gesture";
import { saveDungeonFog, type PlayOutcome } from "@/server/actions/dungeon-tokens";
import type { PaintMode, PaintShape, PaintSize } from "./fog-toolbar";

// El pincel de niebla de «Dirigir»: del puntero a las casillas (con `fog-gesture`), de ahí a la niebla que se ve
// al instante y, al soltar el trazo, UN guardado (`saveDungeonFog`). Los guardados se encolan en `fog-edit`:
// nunca van dos a la vez y, si uno falla, se vuelve a lo último que el servidor aceptó y queda el aviso.
// El hook solo mide y reparte; las reglas están en las piezas puras (probadas aparte).

type Options = {
  worldSlug: string;
  floorId: string;
  cols: number;
  rows: number;
  /** Lado de una casilla en píxeles. */
  cell: number;
  /** La niebla pintada de este piso según el servidor (`null` = sin pincel). */
  server: string | null;
  /** La última lectura del estado falló: lo que llegó no se toma como la niebla del servidor. */
  serverStale: boolean;
  /** Se puede pintar ahora: «Dirigir» con partida, pantalla grande y la herramienta Pincel elegida. */
  painting: boolean;
  setError: (error: string | null) => void;
};

type Edits = Record<string, FogEdit>;

export function useFogPaint({
  worldSlug,
  floorId,
  cols,
  rows,
  cell,
  server,
  serverStale,
  painting,
  setError,
}: Options) {
  const router = useRouter();
  const [mode, setMode] = useState<PaintMode>("show");
  const [size, setSize] = useState<PaintSize>(1);
  const [shape, setShape] = useState<PaintShape>("brush");
  // Una edición por piso: el guardado de un piso puede terminar cuando ya se mira otro
  const [edits, setEdits] = useState<Edits>({});
  const [gesture, setGesture] = useState<Gesture | null>(null);
  // El valor de verdad entre eventos seguidos (el estado se actualiza después de pintar)
  const live = useRef<Gesture | null>(null);
  const captured = useRef<{ element: HTMLElement; pointerId: number } | null>(null);
  // Qué guardado (`seq`) ya se lanzó por piso: un efecto no lanza dos veces el mismo
  const launched = useRef<Record<string, number>>({});
  // El `epoch` de la edición cuando empezó el trazo en curso (ver `commitStroke`)
  const strokeEpoch = useRef(0);

  // Llegó la niebla del servidor (o se cambió de piso): se pone al día lo que está quieto
  const [seen, setSeen] = useState({ floorId, server, cols, rows });
  if (
    seen.floorId !== floorId ||
    seen.server !== server ||
    seen.cols !== cols ||
    seen.rows !== rows
  ) {
    setSeen({ floorId, server, cols, rows });
    if (!serverStale) setEdits((current) => reconcileEdits(current, floorId, server, cols, rows));
  }

  const edit = edits[floorId] ?? newFogEdit(server, cols, rows);
  const shown = gesture?.draft ?? edit.shown;

  const setEdit = (id: string, change: (current: FogEdit) => FogEdit) =>
    setEdits((current) => ({
      ...current,
      [id]: change(current[id] ?? newFogEdit(server, cols, rows)),
    }));

  // Un trazo a medias no sobrevive a apagar el pincel, cambiar de herramienta, salir de «Dirigir» o cambiar de piso
  const cancel = () => {
    live.current = null;
    setGesture(null);
    const held = captured.current;
    captured.current = null;
    if (held?.element.hasPointerCapture(held.pointerId)) {
      held.element.releasePointerCapture(held.pointerId);
    }
  };
  useEffect(() => {
    if (live.current) cancel();
  }, [painting, floorId]);

  // Lanza el guardado que arrancó en cada piso (uno por `seq`) y aplica su resultado
  useEffect(() => {
    const open = launched.current;
    for (const id of Object.keys(open)) if (!(id in edits)) delete open[id];
    for (const [id, current] of Object.entries(edits)) {
      if (current.sending === null || open[id] === current.seq) continue;
      open[id] = current.seq;
      const cells = current.sending;
      setError(null);
      void (async () => {
        let result: PlayOutcome;
        try {
          result = await saveDungeonFog({ worldSlug, floorId: id, cells });
        } catch {
          result = { ok: false, error: esDungeons.errors.failed };
        }
        const apply = result.ok ? saveSucceeded : saveFailed;
        setEdits((now) => (now[id] ? { ...now, [id]: apply(now[id]) } : now));
        if (!result.ok) {
          setError(result.error);
          // la escritura pudo haber llegado aunque la respuesta falló: se vuelve a leer lo que quedó
          router.refresh();
        }
      })();
    }
  }, [edits, worldSlug, setError, router]);

  const cellAt = (event: PointerEvent<HTMLElement>) => {
    // Se mide el SVG en CADA evento (no el contenedor): el contenedor hace scroll y el plano no
    const svg = event.currentTarget.querySelector("svg");
    if (!svg) return null;
    const box = svg.getBoundingClientRect();
    const at = cellFromPoint(event.clientX - box.left, event.clientY - box.top, cell);
    return { col: at.x, row: at.y };
  };

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (!painting || event.button !== 0 || live.current) return;
    const at = cellAt(event);
    if (!at) return;
    event.preventDefault();
    // Primero se captura el puntero: si ya no está activo, lanza y no queda ningún trazo pegado
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      return;
    }
    captured.current = { element: event.currentTarget, pointerId: event.pointerId };
    strokeEpoch.current = edit.epoch;
    const next = startGesture(shown, event.pointerId, at, { shape, mode, size }, cols, rows);
    live.current = next;
    setGesture(next);
  };

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const active = live.current;
    if (!active || event.pointerId !== active.pointerId) return;
    const at = cellAt(event);
    if (!at) return;
    const next = moveGesture(active, at, cols, rows);
    if (next === active) return;
    live.current = next;
    setGesture(next);
  };

  const finish = (event: PointerEvent<HTMLElement>, commit: boolean) => {
    const active = live.current;
    if (!active || event.pointerId !== active.pointerId) return;
    const epoch = strokeEpoch.current;
    cancel();
    if (commit) setEdit(floorId, (current) => commitStroke(current, active.draft, epoch));
  };

  const undo = () => {
    if (live.current) return;
    setEdit(floorId, undoPaint);
  };

  const clear = () => {
    if (live.current || !hasPaint(edit)) return;
    if (!window.confirm(esDungeons.play.paint.clearConfirm)) return;
    setEdit(floorId, clearPaint);
  };

  /**
   * «Ocultar piso» ya salió bien: borra también la niebla pintada del piso (la repone `restore`). Va por la misma cola que
   * los trazos (un guardado con todo «0» borra la fila), así no se cruza con uno en vuelo. Hay que llamarla desde
   * la misma pasada de dibujo donde se tocó el botón: la función guarda el piso de ese momento, aunque después se
   * cambie de piso mientras la acción responde.
   */
  const wipe = () => setEdit(floorId, wipePaint);

  /**
   * «Deshacer» de «Ocultar piso»: repone lo pintado en ESE piso, que puede no ser el que se mira. `now` es lo que hay
   * pintado ahí según el servidor.
   */
  const restore = (id: string, cells: string, now: string | null) =>
    setEdits((current) => ({
      ...current,
      [id]: restorePaint(current[id] ?? fogEditFrom(now ?? "0".repeat(cells.length)), cells),
    }));

  return {
    mode,
    setMode,
    size,
    setSize,
    shape,
    setShape,
    /** La niebla a dibujar (con el trazo en curso). */
    cells: shown,
    /** El rectángulo que se arrastra, en casillas, para la vista previa. */
    previewRect: gesture ? gestureRect(gesture) : null,
    canUndo: canUndoPaint(edit) && !gesture,
    canClear: hasPaint({ ...edit, shown }),
    /** Hay un guardado en vuelo o esperando en algún piso. */
    saving: Object.values(edits).some((one) => one.sending !== null),
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: (event: PointerEvent<HTMLElement>) => finish(event, true),
      onPointerCancel: (event: PointerEvent<HTMLElement>) => finish(event, false),
      onLostPointerCapture: (event: PointerEvent<HTMLElement>) => finish(event, false),
    },
    undo,
    clear,
    wipe,
    restore,
  };
}
