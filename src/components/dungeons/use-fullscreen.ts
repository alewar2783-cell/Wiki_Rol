"use client";

import { type RefObject, useCallback, useSyncExternalStore } from "react";

// Pantalla completa del navegador (API Fullscreen) sobre un contenedor, para mostrar el plano en una TV. La lógica
// de entrar y salir es pura (recibe el `document` y el elemento) para probarla sin navegador.

export type FullscreenEl = { requestFullscreen?: () => Promise<void> };
export type FullscreenDoc = {
  fullscreenEnabled?: boolean;
  fullscreenElement: unknown;
  exitFullscreen?: () => Promise<void>;
};

/** Si el navegador deja pasar un elemento a pantalla completa (en iPhone, por ejemplo, no). */
export function fullscreenSupported(doc: FullscreenDoc | null): boolean {
  return doc?.fullscreenEnabled === true;
}

/** Si el elemento dado es el que está ahora en pantalla completa. */
export function isFullscreen(doc: FullscreenDoc | null, el: unknown): boolean {
  return doc !== null && el !== null && doc.fullscreenElement === el;
}

/** Entra o sale de la pantalla completa. Nunca lanza: un rechazo del navegador se devuelve como `failed`. */
export async function toggleFullscreen(
  doc: FullscreenDoc | null,
  el: FullscreenEl | null,
): Promise<"entered" | "exited" | "unsupported" | "failed"> {
  if (!doc || !el || !fullscreenSupported(doc)) return "unsupported";
  try {
    if (isFullscreen(doc, el)) {
      await doc.exitFullscreen?.();
      return "exited";
    }
    if (!el.requestFullscreen) return "unsupported";
    await el.requestFullscreen();
    return "entered";
  } catch {
    return "failed";
  }
}

const subscribeNothing = () => () => {};

const subscribeChange = (onChange: () => void) => {
  document.addEventListener("fullscreenchange", onChange);
  return () => document.removeEventListener("fullscreenchange", onChange);
};

/**
 * Estado de la pantalla completa de un contenedor: si se puede, si está activa y cómo alternarla. `active` se
 * entera de `fullscreenchange`, así que también sigue cuando se sale con Esc.
 */
export function useFullscreen(ref: RefObject<HTMLElement | null>): {
  supported: boolean;
  active: boolean;
  toggle: () => void;
} {
  // En el servidor y antes de hidratar es `false`: el botón aparece recién en el navegador
  const supported = useSyncExternalStore(
    subscribeNothing,
    () => fullscreenSupported(document),
    () => false,
  );
  const active = useSyncExternalStore(
    subscribeChange,
    () => isFullscreen(document, ref.current),
    () => false,
  );
  const toggle = useCallback(() => {
    void toggleFullscreen(document, ref.current);
  }, [ref]);
  return { supported, active, toggle };
}
