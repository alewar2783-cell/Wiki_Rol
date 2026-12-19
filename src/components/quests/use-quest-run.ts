"use client";

import { useRouter } from "@/components/panels/panel-context";
import { useState, useTransition } from "react";
import { es } from "@/i18n/es";
import type { QuestOutcome } from "@/server/actions/quests";

/**
 * Corre una acción de misiones y refresca la pantalla, también si falló (lo que se escribe en varios pasos puede
 * haber quedado a medias). Devuelve el resultado, o null si no salió bien.
 */
export function useQuestRun() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // hasta que no llegan los datos nuevos, otra edición mandaría los viejos
  const [refreshing, startRefresh] = useTransition();

  const run = async (action: () => Promise<QuestOutcome>) => {
    setError(null);
    setSaving(true);
    try {
      const result = await action();
      if (!result.ok) setError(result.error);
      return result.ok ? result : null;
    } catch {
      setError(es.quests.errors.generic);
      return null;
    } finally {
      startRefresh(() => router.refresh());
      setSaving(false);
    }
  };

  return { run, error, setError, pending: saving || refreshing };
}
