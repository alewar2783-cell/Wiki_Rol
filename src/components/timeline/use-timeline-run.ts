"use client";

import { useRouter } from "@/components/panels/panel-context";
import { useState, useTransition } from "react";
import { es } from "@/i18n/es";
import type { TimelineOutcome } from "@/server/actions/timelines";

/**
 * Corre una acción de la línea de tiempo y refresca la pantalla, también si falló: lo que se escribe en tandas
 * (varios eventos, un reordenamiento) puede haber quedado a medias. Devuelve el resultado, o null si no salió bien.
 */
export function useTimelineRun() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // hasta que no llegan los datos nuevos, otra edición mandaría los viejos
  const [refreshing, startRefresh] = useTransition();

  const run = async <T extends TimelineOutcome>(
    action: () => Promise<T>,
  ): Promise<Extract<T, { ok: true }> | null> => {
    setError(null);
    setSaving(true);
    try {
      const result = await action();
      if (!result.ok) setError(result.error);
      return result.ok ? (result as Extract<T, { ok: true }>) : null;
    } catch {
      setError(es.timeline.errors.generic);
      return null;
    } finally {
      startRefresh(() => router.refresh());
      setSaving(false);
    }
  };

  return { run, error, setError, pending: saving || refreshing };
}
