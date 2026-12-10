"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { es } from "@/i18n/es";
import type { TimelineOutcome } from "@/server/actions/timelines";

/**
 * Corre una acción de la línea de tiempo y refresca la pantalla, también si falló: lo que se escribe en tandas
 * (varios eventos, un reordenamiento) puede haber quedado a medias. Devuelve el resultado, o null si no salió bien.
 */
export function useTimelineRun() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const run = async (action: () => Promise<TimelineOutcome>) => {
    setError(null);
    setPending(true);
    try {
      const result = await action();
      if (!result.ok) setError(result.error);
      return result.ok ? result : null;
    } catch {
      setError(es.timeline.errors.generic);
      return null;
    } finally {
      router.refresh();
      setPending(false);
    }
  };

  return { run, error, setError, pending };
}
