"use client";

import { useState } from "react";
import { esDungeons } from "@/i18n/dungeons";
import type { DungeonOutcome } from "@/server/actions/dungeons";

/**
 * Corre una acción de mazmorras: guarda el error para mostrarlo y devuelve el resultado (con el `id` si la acción
 * lo da). Las acciones ya refrescan la pantalla ellas mismas; una excepción (red caída…) se traduce a un error.
 */
export function useDungeonRun() {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const run = async (action: () => Promise<DungeonOutcome>): Promise<DungeonOutcome> => {
    setError(null);
    setPending(true);
    try {
      const result = await action();
      if (!result.ok) setError(result.error);
      return result;
    } catch {
      setError(esDungeons.errors.failed);
      return { ok: false, error: esDungeons.errors.failed };
    } finally {
      setPending(false);
    }
  };

  return { run, error, setError, pending };
}
