"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { es } from "@/i18n/es";
import {
  canUndo as historyCanUndo,
  emptyHistory,
  type FogHistory,
  pushSnapshot,
  undoSnapshot,
} from "@/lib/fog/history";
import { cloneMask, fillMask, type FogMask, gridFor, packMask } from "@/lib/fog/mask";
import { clampPoint } from "@/lib/maps/pins";
import { disableFog, enableFog, saveFog } from "@/server/actions/map-fog";
import type { FogData, FogViewer } from "@/server/queries/map-fog";
import { fogToMask } from "./fog-state";
import {
  applyGesture,
  beginGesture,
  brushSizeBounds,
  clampBrushSize,
  extendGesture,
  type FogGesture,
  type FogPaintHandlers,
  type FogPoint,
  type FogTool,
  previewMask,
  SAVE_DELAY_MS,
  shouldAdoptServerMask,
  toolShape,
} from "./fog-tools";

// F9b (niebla de guerra): el editor de la niebla del GM. Lleva una máscara de TRABAJO en memoria (la que
// se pinta y se ve en vivo), el historial de deshacer y el guardado con espera. Las lecturas que llegan
// del servidor (los avisos en tiempo real, incluidos los de sus propios guardados) solo reemplazan la
// máscara de trabajo cuando no hay nada sin guardar (ver `shouldAdoptServerMask`): el GM nunca pierde un
// trazo porque llegue el eco de un guardado anterior.

/** Cuántos guardados propios se recuerdan para reconocer sus ecos atrasados. */
const SAVED_KEPT = 6;

type Args = {
  worldId: string;
  mapId: string;
  size: { width: number; height: number };
  /** La niebla que se ve ahora (de `useFogLive`). */
  fog: FogData | null;
  editable: FogViewer["editable"];
  /** El modo «Niebla» está encendido: al apagarse se guarda lo pendiente. */
  active: boolean;
  /** Vuelve a pedir la niebla al servidor (tras activar o desactivar). */
  reload: () => Promise<void>;
};

const sameBits = (a: FogMask, b: FogMask): boolean =>
  a.bits.length === b.bits.length && a.bits.every((byte, index) => byte === b.bits[index]);

type Live = { gesture: FogGesture; base: FogMask; preview: FogMask | null };

export function useFogEditor({ worldId, mapId, size, fog, editable, active, reload }: Args) {
  const [tool, setTool] = useState<FogTool>("brush-reveal");
  const [chosenSize, setChosenSize] = useState<number | null>(null);
  const [display, setDisplay] = useState<FogMask | null>(null);
  const [undoable, setUndoable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const bounds = useMemo(
    () =>
      brushSizeBounds(
        fog ? { cols: fog.cols, rows: fog.rows, cell: fog.cell } : gridFor(size.width, size.height),
      ),
    [fog, size.width, size.height],
  );
  const brushSize = clampBrushSize(chosenSize ?? bounds.default, bounds);
  const setBrushSize = useCallback(
    (value: number) => setChosenSize(clampBrushSize(value, bounds)),
    [bounds],
  );

  // Lo último que dicen las props, para los manejadores y los temporizadores (que viven más que un render)
  const latest = useRef({ worldId, mapId, size, fog, editable, reload, tool, brushSize });
  useEffect(() => {
    latest.current = { worldId, mapId, size, fog, editable, reload, tool, brushSize };
  });

  const alive = useRef(true);
  const working = useRef<FogMask | null>(null); // la máscara de trabajo (se muta)
  const history = useRef<FogHistory>(emptyHistory());
  const live = useRef<Live | null>(null); // el gesto en curso
  const dirty = useRef(false); // hay cambios sin guardar
  const editSeq = useRef(0); // cuenta de cambios, para saber si llegaron más durante un guardado
  const chain = useRef<Promise<void>>(Promise.resolve()); // los guardados van de uno en uno
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const frame = useRef<number | null>(null);
  const known = useRef<string | null>(null); // la máscara (base64) que el servidor tiene, según lo último guardado o leído
  const saved = useRef<string[]>([]);
  const playthrough = useRef<string | null>(null);

  // --- Dibujo en vivo: a lo sumo un redibujado por fotograma ------------------------------------
  const draw = useCallback(() => {
    if (frame.current !== null) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      if (!alive.current) return;
      const preview = live.current?.preview ?? null;
      const mask = working.current;
      // Una copia siempre: la capa decide si redibuja por la identidad de la máscara
      setDisplay(preview ?? (mask ? cloneMask(mask) : null));
    });
  }, []);

  // --- Guardado con espera ----------------------------------------------------------------------
  const clearTimer = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  }, []);

  // Se define más abajo (necesita `adopt`); los guardados no dependen de ella para empezar
  const adoptRef = useRef<() => void>(() => {});

  const saveNow = useCallback(async (): Promise<void> => {
    const { worldId: world, mapId: map, editable: target } = latest.current;
    const mask = working.current;
    if (!dirty.current || !mask || !target) return;
    const seq = editSeq.current;
    const packed = packMask(mask);
    let message: string | null = null;
    try {
      const result = await saveFog({
        worldId: world,
        mapId: map,
        playthroughId: target.playthroughId,
        cols: mask.cols,
        rows: mask.rows,
        cell: mask.cell,
        mask: packed,
      });
      if (!result.ok) message = result.error;
    } catch {
      message = es.maps.fog.errors.generic;
    }
    if (message !== null) {
      // Sigue pendiente: el próximo cambio, o salir del modo, lo vuelve a intentar
      if (alive.current) setError(message);
      return;
    }
    saved.current = [...saved.current, packed].slice(-SAVED_KEPT);
    known.current = packed;
    if (editSeq.current === seq) dirty.current = false;
    if (alive.current) setError(null);
    // Si ya no hay nada pendiente, lo que llegó mientras tanto del servidor puede ser más nuevo
    if (!dirty.current) adoptRef.current();
  }, []);

  const flush = useCallback((): Promise<void> => {
    clearTimer();
    chain.current = chain.current.then(saveNow, saveNow);
    return chain.current;
  }, [clearTimer, saveNow]);

  const changed = useCallback(() => {
    dirty.current = true;
    editSeq.current += 1;
    setUndoable(historyCanUndo(history.current));
  }, []);

  const scheduleSave = useCallback(() => {
    clearTimer();
    timer.current = setTimeout(() => {
      timer.current = null;
      void flush();
    }, SAVE_DELAY_MS);
  }, [clearTimer, flush]);

  // --- Lo que llega del servidor ------------------------------------------------------------------
  const adopt = useCallback(() => {
    const { fog: incoming, editable: target } = latest.current;
    if (!incoming || !target || incoming.playthroughId !== target.playthroughId) {
      // Sin niebla (se desactivó, o ya no hay partida): no queda nada que editar ni que guardar
      if (working.current !== null || playthrough.current !== null) {
        clearTimer();
        working.current = null;
        history.current = emptyHistory();
        saved.current = [];
        known.current = null;
        playthrough.current = null;
        dirty.current = false;
        setUndoable(false);
        draw();
      }
      return;
    }
    if (playthrough.current !== incoming.playthroughId) {
      // Otra partida: lo de antes no vale
      history.current = emptyHistory();
      saved.current = [];
      known.current = null;
      dirty.current = false;
      playthrough.current = incoming.playthroughId;
      setUndoable(false);
    }
    const adopting = shouldAdoptServerMask({
      incoming: incoming.mask,
      current: known.current,
      dirty: dirty.current || live.current !== null,
      saved: saved.current,
    });
    if (!adopting) return;
    const mask = fogToMask(incoming);
    if (!mask) return;
    working.current = mask;
    known.current = incoming.mask;
    draw();
  }, [clearTimer, draw]);
  useEffect(() => {
    adoptRef.current = adopt;
  }, [adopt]);

  useEffect(() => {
    adopt();
  }, [adopt, fog, editable]);

  // Salir del modo guarda lo pendiente; ocultarse o desmontarse también
  useEffect(() => {
    if (!active) void flush();
  }, [active, flush]);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      frame.current = null;
      void flush();
    };
  }, [flush]);

  // --- Gestos del puntero ---------------------------------------------------------------------------
  const sanePoint = useCallback((point: FogPoint): FogPoint | null => {
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
    return clampPoint(point, latest.current.size);
  }, []);

  const paint = useMemo<FogPaintHandlers>(
    () => ({
      onStart(point) {
        const mask = working.current;
        const clean = sanePoint(point);
        if (!mask || !clean || live.current) return;
        const { tool: current, brushSize: radius } = latest.current;
        const gesture = beginGesture(current, clean, radius);
        // Un trazo nuevo reinicia la espera: no se guarda a medias mientras se sigue pintando
        clearTimer();
        live.current = { gesture, base: cloneMask(mask), preview: null };
        if (toolShape(current) === "brush") applyGesture(mask, gesture, radius);
        draw();
      },
      onMove(point) {
        const state = live.current;
        const mask = working.current;
        const clean = sanePoint(point);
        if (!state || !mask || !clean) return;
        state.gesture = extendGesture(state.gesture, clean);
        if (toolShape(state.gesture.tool) === "brush") {
          applyGesture(mask, state.gesture, state.gesture.size);
        } else {
          state.preview = previewMask(state.base, state.gesture);
        }
        draw();
      },
      onEnd(point) {
        const state = live.current;
        if (!state) return;
        live.current = null;
        const clean = point ? sanePoint(point) : null;
        if (clean) state.gesture = extendGesture(state.gesture, clean);
        if (toolShape(state.gesture.tool) === "brush") {
          if (clean && working.current)
            applyGesture(working.current, state.gesture, state.gesture.size);
        } else {
          working.current = previewMask(state.base, state.gesture);
        }
        const mask = working.current;
        if (mask && !sameBits(state.base, mask)) {
          history.current = pushSnapshot(history.current, state.base);
          changed();
          scheduleSave();
        } else {
          // Sin cambios en este gesto: lo anterior sin guardar sigue su camino, y lo que llegó del
          // servidor durante el gesto no se descarta
          if (dirty.current) scheduleSave();
          adopt();
        }
        draw();
      },
    }),
    [sanePoint, draw, changed, scheduleSave, clearTimer, adopt],
  );

  // --- Acciones del panel -----------------------------------------------------------------------------
  const run = useCallback(async (action: () => Promise<string | null>) => {
    setBusy(true);
    setError(null);
    try {
      const message = await action();
      // `null` no borra: un guardado que falló dentro de la acción ya dejó su propio aviso
      if (message !== null && alive.current) setError(message);
    } catch {
      if (alive.current) setError(es.maps.fog.errors.generic);
    } finally {
      if (alive.current) setBusy(false);
    }
  }, []);

  const enable = useCallback(
    () =>
      run(async () => {
        const { worldId: world, mapId: map, editable: target, reload: refetch } = latest.current;
        if (!target) return es.maps.fog.errors.notFound;
        const result = await enableFog({
          worldId: world,
          mapId: map,
          playthroughId: target.playthroughId,
        });
        if (!result.ok) return result.error;
        await refetch();
        return null;
      }),
    [run],
  );

  const disable = useCallback(
    () =>
      run(async () => {
        const { worldId: world, mapId: map, editable: target, reload: refetch } = latest.current;
        if (!target) return es.maps.fog.errors.notFound;
        await flush(); // lo pendiente se guarda antes: si desactivar falla, no se pierde
        const result = await disableFog({
          worldId: world,
          mapId: map,
          playthroughId: target.playthroughId,
        });
        if (!result.ok) return result.error;
        await refetch();
        return null;
      }),
    [run, flush],
  );

  /** Cambio de una sola vez (revelar todo, ocultar todo): primero la instantánea, y se guarda ya. */
  const setAll = useCallback(
    (revealed: boolean) =>
      run(async () => {
        const mask = working.current;
        if (!mask) return null;
        const before = cloneMask(mask);
        fillMask(mask, revealed);
        if (sameBits(before, mask)) return null;
        history.current = pushSnapshot(history.current, before);
        changed();
        draw();
        await flush();
        return null;
      }),
    [run, changed, draw, flush],
  );

  const undo = useCallback(
    () =>
      run(async () => {
        const result = undoSnapshot(history.current);
        if (!result.mask) return null;
        history.current = result.history;
        working.current = cloneMask(result.mask);
        changed();
        draw();
        await flush();
        return null;
      }),
    [run, changed, draw, flush],
  );

  const revealAll = useCallback(() => setAll(true), [setAll]);
  const hideAll = useCallback(() => setAll(false), [setAll]);

  return {
    display,
    tool,
    setTool,
    brushSize,
    setBrushSize,
    bounds,
    canUndo: undoable,
    busy,
    error,
    paint,
    enable,
    disable,
    revealAll,
    hideAll,
    undo,
  };
}
