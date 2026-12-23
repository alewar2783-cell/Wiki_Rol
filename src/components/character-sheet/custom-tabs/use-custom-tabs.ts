"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "@/components/panels/panel-context";
import { es } from "@/i18n/es";
import { type CustomTab, updateBlock } from "@/lib/sheets/custom-tabs";
import {
  createTabPage,
  saveCustomTabs,
  tabPagesHaveContent,
  trashTabPages,
} from "@/server/actions/sheet-prefs";

// Las pestañas propias de la ficha: llegan con la ficha y cada cambio se ve al instante y se guarda
// solo. Si la base lo rechaza, vuelve lo anterior y se dice por qué.

export function useCustomTabs(worldSlug: string, sheetId: string, initial: CustomTab[]) {
  const router = useRouter();
  const [tabs, setTabs] = useState<CustomTab[]>(initial);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef<CustomTab[]>(initial);
  const timer = useRef<number | undefined>(undefined);
  const unsaved = useRef<CustomTab[] | null>(null);
  // Los bloques cuya página se está creando o esperando: no se ofrece crearla dos veces
  const [creating, setCreating] = useState<string[]>([]);

  /** A lo que se vuelve si la base rechaza lo pendiente. */
  const rollback = useRef<CustomTab[]>(initial);
  /** Guarda ya lo pendiente. */
  const flush = useCallback(async () => {
    window.clearTimeout(timer.current);
    const next = unsaved.current;
    if (!next) return true;
    unsaved.current = null;
    const outcome = await saveCustomTabs({ worldSlug, sheetId, tabs: next });
    if (outcome.ok) return true;
    latest.current = rollback.current;
    setTabs(rollback.current);
    setError(es.sheets.customTabs.failed);
    return false;
  }, [worldSlug, sheetId]);

  // Al salir de la ficha, lo escrito en el último instante no se pierde
  useEffect(() => () => void flush(), [flush]);

  /** Aplica el cambio ya y lo guarda poco después (escribir una letra no manda un pedido). */
  const change = useCallback(
    (edit: (tabs: CustomTab[]) => CustomTab[]) => {
      const before = latest.current;
      const next = edit(before);
      if (next === before) return;
      if (!unsaved.current) rollback.current = before;
      latest.current = next;
      unsaved.current = next;
      setTabs(next);
      setError(null);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void flush(), 600);
    },
    [flush],
  );

  /** Crea la página de un bloque «Página» y la deja lista para escribir. */
  const createPage = useCallback(
    async (tabId: string, blockId: string) => {
      const tab = latest.current.find((one) => one.id === tabId);
      const block = tab?.blocks.find((one) => one.id === blockId);
      if (!tab || block?.type !== "page") return;
      setCreating((ids) => [...ids, blockId]);
      const outcome = await createTabPage({ worldSlug, sheetId, title: block.title || tab.name });
      if (!outcome.ok) {
        setError(outcome.error);
        setCreating((ids) => ids.filter((one) => one !== blockId));
        return;
      }
      change((all) => updateBlock(all, tabId, { ...block, pageId: outcome.pageId }));
      // Guardado antes de volver a pedir la ficha: el servidor arma la página según lo guardado
      if (await flush()) router.refresh();
    },
    [worldSlug, sheetId, change, flush, router],
  );

  /** Si hay algo escrito en esas páginas. */
  const hasContent = useCallback(
    (pageIds: string[]) =>
      pageIds.length === 0 ? Promise.resolve(false) : tabPagesHaveContent({ worldSlug, pageIds }),
    [worldSlug],
  );

  /** Manda a la papelera las páginas de lo que se quitó (ya guardado el cambio). */
  const trashPages = useCallback(
    async (pageIds: string[]) => {
      if (pageIds.length === 0 || !(await flush())) return;
      if (!(await trashTabPages({ worldSlug, pageIds }))) setError(es.sheets.customTabs.failed);
    },
    [worldSlug, flush],
  );

  return { tabs, error, change, creating, createPage, hasContent, trashPages, flush };
}

export type CustomTabsApi = ReturnType<typeof useCustomTabs>;
