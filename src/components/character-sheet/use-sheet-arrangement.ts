"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { es } from "@/i18n/es";
import { type Arrangement, EMPTY_ARRANGEMENT } from "@/lib/sheets/arrangement";
import { loadArrangement, saveArrangement } from "@/server/actions/sheet-prefs";

// El acomodo de la ficha: se pide al abrirla y cada cambio se ve al instante y se guarda solo. Si la
// base lo rechaza, vuelve lo anterior. Un compañero recibe uno vacío: ve la ficha como siempre.

export function useSheetArrangement(worldSlug: string, sheetId: string) {
  const [data, setData] = useState<Arrangement>(EMPTY_ARRANGEMENT);
  // Sin haber leído lo guardado no se cambia nada: un cambio lo pisaría entero
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(data);
  const version = useRef(0);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    void loadArrangement({ worldSlug, sheetId }).then((outcome) => {
      if (!alive || !outcome.ok) return;
      latest.current = outcome.arrangement;
      setData(outcome.arrangement);
      setLoaded(true);
    });
    return () => {
      alive = false;
    };
  }, [worldSlug, sheetId]);

  const change = useCallback(
    (edit: (current: Arrangement) => Arrangement) => {
      const before = latest.current;
      const next = edit(before);
      latest.current = next;
      setData(next);
      setError(null);
      setSaving(true);
      const mine = ++version.current;
      // Varios toques seguidos se guardan juntos; salir de la ficha no cancela el guardado
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        void saveArrangement({ worldSlug, sheetId, arrangement: next }).then((outcome) => {
          if (mine !== version.current) return;
          setSaving(false);
          if (outcome.ok) return;
          latest.current = before;
          setData(before);
          setError(es.sheets.arrange.failed);
        });
      }, 300);
    },
    [worldSlug, sheetId],
  );

  return { data, loaded, saving, error, change };
}
