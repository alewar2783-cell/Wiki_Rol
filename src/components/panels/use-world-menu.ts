"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import type { WorldMenu } from "@/lib/panels/menu";

const WIDE = "(min-width: 768px)";

function subscribeWide(onChange: () => void) {
  const query = window.matchMedia(WIDE);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/**
 * El menú del mundo, pedido después de la página. En la PC está a la vista: se pide enseguida. En el celular está guardado
 * abajo: se pide al primer toque (o si algo en pantalla lo necesita, `needed`), y así no compite con el texto.
 */
export function useWorldMenu({
  worldSlug,
  menuKey,
  stamp,
  needed,
}: {
  worldSlug: string;
  menuKey: string;
  stamp: string;
  needed: boolean;
}) {
  const wide = useSyncExternalStore(
    subscribeWide,
    () => window.matchMedia(WIDE).matches,
    () => false,
  );
  const [touched, setTouched] = useState(false);
  const [menu, setMenu] = useState<WorldMenu | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const wanted = wide || needed || touched;

  useEffect(() => {
    if (touched) return;
    const touch = () => setTouched(true);
    const events = ["pointerdown", "keydown"] as const;
    events.forEach((name) =>
      window.addEventListener(name, touch, { capture: true, passive: true }),
    );
    return () =>
      events.forEach((name) => window.removeEventListener(name, touch, { capture: true }));
  }, [touched]);

  // `stamp` cambia cuando el servidor vuelve a dibujar el marco (algo cambió): se pide de nuevo y mientras queda el anterior
  useEffect(() => {
    if (!wanted) return;
    const abort = new AbortController();
    fetch(`/w/${worldSlug}/menu`, { signal: abort.signal })
      .then((response) => {
        if (!response.ok) throw new Error(String(response.status));
        return response.json() as Promise<WorldMenu>;
      })
      .then((next) => {
        if (abort.signal.aborted) return;
        // Otra pestaña cambió cómo se mira («Ver como…»): ese menú no es el de esta pantalla
        const mine = next.key === menuKey;
        if (mine) setMenu(next);
        setFailed(!mine);
      })
      .catch(() => {
        if (!abort.signal.aborted) setFailed(true);
      });
    return () => abort.abort();
  }, [wanted, worldSlug, menuKey, stamp, attempt]);

  const retry = useCallback(() => {
    setFailed(false);
    setAttempt((before) => before + 1);
  }, []);
  const current = menu?.key === menuKey ? menu : null;
  return { menu: current, failed: failed && !current, retry };
}
