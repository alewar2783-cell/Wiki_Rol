"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * Si la ventana cumple una media query, y se entera cuando cambia (p. ej. al girar o redimensionar).
 * En el servidor, y en la primera pintura antes de hidratar, es `false`.
 */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}
