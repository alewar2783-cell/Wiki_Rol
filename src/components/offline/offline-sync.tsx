"use client";

import { useEffect } from "react";
import { loadSync } from "@/lib/offline/load";

/** Si no se pudo preguntar (la red recién vuelve), se reintenta a los 3 y a los 20 segundos. */
const RETRIES_MS = [3_000, 20_000];
/** Al volver a una app que quedó abierta, o al dejarla, se comprueba otra vez si pasó este tiempo. */
const STALE_MS = 5 * 60 * 1000;

/**
 * Pone al día lo guardado para usar sin internet al abrir la app, al volver la conexión y al volver a una app que quedó
 * abierta o dejarla (T4 y T6a): así la ficha guardada es la última. Sin nada elegido no pide nada. No dibuja nada.
 */
export function OfflineSync() {
  useEffect(() => {
    let timer: number | undefined;
    let running = false;
    let last = 0;
    const run = async (attempt = 0, force = false) => {
      window.clearTimeout(timer);
      if (running) return;
      running = true;
      last = Date.now();
      const complete = await loadSync()
        .then((sync) => sync?.syncOffline(force) ?? true)
        .catch(() => true); // sin IndexedDB no hay nada que comprobar
      running = false;
      const wait = RETRIES_MS[attempt];
      if (!complete && wait !== undefined)
        timer = window.setTimeout(() => run(attempt + 1, force), wait);
    };
    const onOnline = () => void run(0, true);
    const onVisible = () => {
      if (Date.now() - last > STALE_MS) void run();
    };
    void run();
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  return null;
}
