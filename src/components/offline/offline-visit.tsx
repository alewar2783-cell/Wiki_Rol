"use client";

import { useEffect } from "react";
import { loadSync } from "@/lib/offline/load";

/** Guarda la página que se está leyendo, si la persona conserva «Páginas visitadas», la opción de la T4. */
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
    loadSync()
      .then((sync) => sync?.saveVisit({ id, worldSlug, path }))
      .catch(() => {});
  }, [id, worldSlug, path]);
  return null;
}
