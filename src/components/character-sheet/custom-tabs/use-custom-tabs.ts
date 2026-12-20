"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { es } from "@/i18n/es";
import type { CustomTab } from "@/lib/sheets/custom-tabs";
import { loadCustomTabs, saveCustomTabs } from "@/server/actions/sheet-prefs";

// Las pestañas propias de la ficha: se piden al abrirla y cada cambio se ve al instante y se guarda
// solo. Si la base lo rechaza, vuelve lo anterior y se dice por qué. Un compañero de partida no
// recibe nada: para él no hay pestañas propias.

export function useCustomTabs(worldSlug: string, sheetId: string) {
  const [tabs, setTabs] = useState<CustomTab[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef<CustomTab[]>([]);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    void loadCustomTabs({ worldSlug, sheetId }).then((outcome) => {
      if (!alive || !outcome.ok) return;
      latest.current = outcome.tabs;
      setTabs(outcome.tabs);
    });
    return () => {
      alive = false;
      window.clearTimeout(timer.current);
    };
  }, [worldSlug, sheetId]);

  /** Aplica el cambio ya y lo guarda poco después (escribir una letra no manda un pedido). */
  const change = useCallback(
    (edit: (tabs: CustomTab[]) => CustomTab[]) => {
      const before = latest.current;
      const next = edit(before);
      if (next === before) return;
      latest.current = next;
      setTabs(next);
      setError(null);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        void saveCustomTabs({ worldSlug, sheetId, tabs: next }).then((outcome) => {
          if (outcome.ok) return;
          latest.current = before;
          setTabs(before);
          setError(es.sheets.customTabs.failed);
        });
      }, 600);
    },
    [worldSlug, sheetId],
  );

  return { tabs: tabs ?? [], loaded: tabs !== null, error, change };
}
