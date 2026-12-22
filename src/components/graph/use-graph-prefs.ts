"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { GRAPH_PREFS_KEY, type GraphViewPrefs, readGraphPrefs } from "@/lib/graph/view-prefs";

const EVENT = "wiki-graph-view-changed";

function readStored(): string | null {
  try {
    return localStorage.getItem(GRAPH_PREFS_KEY);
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

/** Cómo quiere ver el grafo quien mira, guardado en su navegador. */
export function useGraphPrefs() {
  const raw = useSyncExternalStore(subscribe, readStored, () => null);
  const prefs = useMemo(() => readGraphPrefs(raw), [raw]);
  const save = useCallback((change: Partial<GraphViewPrefs>) => {
    try {
      const next = { ...readGraphPrefs(readStored()), ...change };
      localStorage.setItem(GRAPH_PREFS_KEY, JSON.stringify(next));
    } catch {
      // sin almacenamiento no hay memoria
    }
    window.dispatchEvent(new Event(EVENT));
  }, []);
  return { prefs, save };
}
