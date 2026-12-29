"use client";

import { useCallback } from "react";
import { useWorkspace } from "@/components/panels/workspace";
import { isSheet } from "@/lib/panels/sections";

/** Abre el panel de la derecha en «Mi IA». En el celular, la hoja que sube desde abajo. */
export function useOpenAssistant(): () => void {
  const { update, setSheet, worldSlug, main } = useWorkspace();
  const onSheet = isSheet(worldSlug, main);
  return useCallback(() => {
    update((before) => ({
      ...before,
      dockTab: "ai",
      ...(onSheet ? { sheetDock: true } : { dock: true }),
    }));
    if (window.matchMedia("(max-width: 767.98px)").matches) setSheet("dock");
  }, [onSheet, setSheet, update]);
}
