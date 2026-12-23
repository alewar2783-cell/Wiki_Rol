"use client";

import { useCallback, useSyncExternalStore } from "react";
import {
  isCompact,
  isFolded,
  layoutStorageKey,
  readLayout,
  setFolds,
  setShortcuts,
  type SheetLayoutPrefs,
  shortcutsOf,
  toggleCompact,
  toggleFold,
  toggleSide,
} from "@/lib/sheets/layout-prefs";

// El acomodo de la ficha de cada jugador. En la tanda b) pasa a la base; esta interfaz no cambia.

const EVENT = "wiki-sheet-layout-changed";

function readStored(sheetId: string): string | null {
  try {
    return localStorage.getItem(layoutStorageKey(sheetId));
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

export function useSheetLayout(sheetId: string) {
  const raw = useSyncExternalStore(
    subscribe,
    () => readStored(sheetId),
    () => null,
  );
  const prefs = readLayout(raw);
  const save = useCallback(
    (change: (prefs: SheetLayoutPrefs) => SheetLayoutPrefs) => {
      try {
        const next = change(readLayout(readStored(sheetId)));
        localStorage.setItem(layoutStorageKey(sheetId), JSON.stringify(next));
      } catch {
        // sin almacenamiento no hay memoria
      }
      window.dispatchEvent(new Event(EVENT));
    },
    [sheetId],
  );
  return {
    sideCollapsed: prefs.sideCollapsed,
    folded: (key: string) => isFolded(prefs, key),
    toggleFold: (key: string) => save((current) => toggleFold(current, key)),
    setFolds: (keys: readonly string[], listed: boolean) =>
      save((current) => setFolds(current, keys, listed)),
    compact: (key: string) => isCompact(prefs, key),
    toggleCompact: (key: string) => save((current) => toggleCompact(current, key)),
    toggleSide: () => save(toggleSide),
    shortcuts: (key: string) => shortcutsOf(prefs, key),
    setShortcuts: (key: string, values: readonly number[]) =>
      save((current) => setShortcuts(current, key, values)),
  };
}
