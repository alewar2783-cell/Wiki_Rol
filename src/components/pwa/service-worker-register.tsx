"use client";

import { useEffect } from "react";

/**
 * Registra el service worker (public/sw.js) en todas las pantallas: él guarda el audio y los mapas (F8a/F8b) y la
 * pantalla de «sin conexión» (F12d). Sin service worker la web funciona igual, solo que no se puede instalar.
 */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
}
