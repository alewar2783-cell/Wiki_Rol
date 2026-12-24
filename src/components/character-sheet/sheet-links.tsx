"use client";

import { createContext, type ReactNode, useCallback, useContext, useMemo } from "react";
import { usePanelIndex, useRouter } from "@/components/panels/panel-context";
import { useOptionalWorkspace } from "@/components/panels/workspace";
import { sheetAbilityPath, sheetItemPath } from "@/lib/sheet-path";

// Dónde se abre un objeto o una habilidad de la ficha: en su propio panel, al lado (panel-links.tsx).

const SheetLinksContext = createContext({ worldSlug: "", sheetId: "" });

export function SheetLinksProvider({
  worldSlug,
  sheetId,
  children,
}: {
  worldSlug: string;
  sheetId: string;
  children: ReactNode;
}) {
  const value = useMemo(() => ({ worldSlug, sheetId }), [worldSlug, sheetId]);
  return <SheetLinksContext value={value}>{children}</SheetLinksContext>;
}

export function useSheetLinks() {
  const { worldSlug, sheetId } = useContext(SheetLinksContext);
  const itemHref = useCallback(
    (id: string) => sheetItemPath(worldSlug, sheetId, id),
    [worldSlug, sheetId],
  );
  const abilityHref = useCallback(
    (id: string) => sheetAbilityPath(worldSlug, sheetId, id),
    [worldSlug, sheetId],
  );
  return { itemHref, abilityHref };
}

/** Abre un objeto o una habilidad sin que nadie toque un enlace (lo recién creado). */
export function useOpenPart(): (href: string) => void {
  const workspace = useOptionalWorkspace();
  const router = useRouter();
  const index = usePanelIndex();
  const openBeside = workspace?.openBeside;
  return useCallback(
    (href) => {
      if (openBeside) openBeside(href, index);
      else router.push(href);
    },
    [index, openBeside, router],
  );
}
