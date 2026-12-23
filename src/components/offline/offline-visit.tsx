"use client";

import { useEffect } from "react";
import { OFFLINE_CHANGED, saveVisit } from "@/lib/offline/sync";

/** Guarda la página que se está leyendo, si la opción está prendida (T4). Al prenderla, también guarda la que ya está abierta. */
export function OfflineVisit({
  id,
  worldSlug,
  path,
}: {
  id: string;
  worldSlug: string;
  path: string;
}) {
  useEffect(() => {
    const save = () => void saveVisit({ id, worldSlug, path }).catch(() => {});
    save();
    window.addEventListener(OFFLINE_CHANGED, save);
    return () => window.removeEventListener(OFFLINE_CHANGED, save);
  }, [id, worldSlug, path]);
  return null;
}
