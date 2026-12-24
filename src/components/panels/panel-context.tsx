"use client";

import { usePathname as useNextPathname, useRouter as useNextRouter } from "next/navigation";
import { createContext, useCallback, useContext, useMemo } from "react";

// Una pantalla puede estar en el panel principal (la maneja el router de Next) o en uno lateral (su dirección no es la de la
// barra del navegador). Los componentes de las pantallas usan estos ganchos en vez de los de next/navigation y andan igual
// en los dos.

type SidePanel = {
  /** Su dirección, con consulta y ancla. */
  href: string;
  /** Qué lugar ocupa: 0 es el principal. */
  index: number;
  /** Ir a otra dirección dentro del mismo panel. */
  go: (href: string) => void;
};

const SidePanelContext = createContext<SidePanel | null>(null);
export const SidePanelProvider = SidePanelContext.Provider;

/** ¿Estoy en un panel lateral? */
export const useIsSidePanel = () => useContext(SidePanelContext) !== null;

/** Qué lugar ocupa el panel donde está el componente (0: el principal). */
export const usePanelIndex = () => useContext(SidePanelContext)?.index ?? 0;

/** Como `usePathname` de Next, pero del panel donde está el componente. */
export function usePathname(): string {
  const pathname = useNextPathname();
  const panel = useContext(SidePanelContext);
  return panel ? (panel.href.split(/[?#]/)[0] ?? "") : pathname;
}

/** Para leer lo que sigue a la ruta en la dirección de este panel: su consulta y su ancla («?objeto=…#b-1»). */
export function useAddressTail(): () => string {
  const panel = useContext(SidePanelContext);
  return useCallback(
    () => /[?#].*$/.exec(panel ? panel.href : window.location.href)?.[0] ?? "",
    [panel],
  );
}

/** Como `useRouter` de Next: en un panel lateral, navegar cambia ese panel. `refresh` renueva todo. */
export function useRouter(): ReturnType<typeof useNextRouter> {
  const router = useNextRouter();
  const panel = useContext(SidePanelContext);
  return useMemo(
    () => (panel ? { ...router, push: panel.go, replace: panel.go } : router),
    [router, panel],
  );
}
