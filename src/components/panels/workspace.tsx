"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { Card, Section, SectionId } from "@/lib/panels/cards";
import { canSitBeside, parsePanelHref, samePanel } from "@/lib/panels/routes";
import {
  addRecent,
  addShortcut,
  closePanel,
  emptyWorkspace,
  openPanel,
  pinTab,
  readWorkspace,
  type Workspace,
} from "@/lib/panels/workspace";

type WorkspaceApi = {
  worldSlug: string;
  worldName: string;
  isGm: boolean;
  home: string;
  /** La dirección del panel principal. */
  main: string;
  isHome: boolean;
  /** Cambia cada vez que el servidor vuelve a dibujar el marco: los paneles laterales se renuevan con él. */
  stamp: string;
  state: Workspace;
  update: (change: (state: Workspace) => Workspace) => void;
  /** Abrir en el panel activo, en uno dado, o al lado. */
  open: (href: string, at?: number | "beside") => void;
  close: (index: number) => void;
  goHome: () => void;
  pin: (href: string) => void;
  openTab: (href: string) => void;
  addShortcut: (href: string) => void;
  sections: Section[];
  section: SectionId;
  setSection: (id: SectionId) => void;
  /** La tarjeta de una dirección, o null si ya no está (o dejó de verse). */
  card: (href: string) => Card | null;
  cards: Card[];
  /** Celular: qué hoja está abierta desde abajo. */
  sheet: "list" | "dock" | "more" | null;
  setSheet: (sheet: "list" | "dock" | "more" | null) => void;
};

const Context = createContext<WorkspaceApi | null>(null);

export function useWorkspace(): WorkspaceApi {
  const value = useContext(Context);
  if (!value) throw new Error("useWorkspace fuera de WorkspaceProvider");
  return value;
}

const CHANGED = "wiki:workspace";

function readRaw(key: string): string {
  try {
    return localStorage.getItem(key) ?? "";
  } catch {
    return memory.get(key) ?? ""; // navegador sin almacenamiento: dura lo que dure la pestaña
  }
}
const memory = new Map<string, string>();

function writeRaw(key: string, raw: string) {
  try {
    localStorage.setItem(key, raw);
  } catch {
    memory.set(key, raw);
  }
  window.dispatchEvent(new Event(CHANGED));
}

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGED, onChange);
  return () => window.removeEventListener(CHANGED, onChange);
}

export function WorkspaceProvider({
  worldSlug,
  worldName,
  isGm,
  userId,
  stamp,
  sections,
  cards,
  children,
}: {
  worldSlug: string;
  worldName: string;
  isGm: boolean;
  /** Cada cuenta tiene su mesa, aunque compartan navegador. */
  userId: string;
  stamp: string;
  sections: Section[];
  cards: Card[];
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const main = search ? `${pathname}?${search}` : pathname;
  const home = `/w/${worldSlug}`;
  const isHome = parsePanelHref(worldSlug, main)?.kind === "home";

  const key = `wiki:mesa:${userId}:${worldSlug}`;
  const raw = useSyncExternalStore(
    subscribe,
    () => readRaw(key),
    () => "",
  );
  const state = useMemo(() => (raw ? readWorkspace(raw) : emptyWorkspace), [raw]);
  const update = useCallback(
    (change: (state: Workspace) => Workspace) => {
      // Se lee de nuevo: dos cambios seguidos no deben pisarse
      const before = readWorkspace(readRaw(key));
      const after = change(before);
      if (after !== before) writeRaw(key, JSON.stringify(after));
    },
    [key],
  );

  const [section, setSectionState] = useState<SectionId>("wiki");
  const [sheet, setSheet] = useState<"list" | "dock" | "more" | null>(null);
  const same = useCallback((a: string, b: string) => samePanel(worldSlug, a, b), [worldSlug]);

  const byKey = useMemo(() => {
    const map = new Map<string, Card>();
    for (const card of cards) {
      const route = parsePanelHref(worldSlug, card.href);
      if (route && !map.has(route.key)) map.set(route.key, card);
    }
    return map;
  }, [cards, worldSlug]);
  const card = useCallback(
    (href: string) => byKey.get(parsePanelHref(worldSlug, href)?.key ?? "") ?? null,
    [byKey, worldSlug],
  );

  const mainRef = useRef(main);
  useEffect(() => {
    mainRef.current = main;
  }, [main]);

  const open = useCallback(
    (href: string, at?: number | "beside") => {
      setSheet(null);
      const route = parsePanelHref(worldSlug, href);
      if (!route) {
        router.push(href);
        return;
      }
      const current = mainRef.current;
      const atHome = parsePanelHref(worldSlug, current)?.kind === "home";
      let go = null as string | null;
      update((before) => {
        // Desde el inicio no hay nada al lado de qué ponerlo
        const wanted = atHome || !canSitBeside(route) ? 0 : (at ?? before.active);
        const result = openPanel(before, current, route.href, wanted, same);
        go = result.go;
        return addRecent(result.state, route.href, Date.now(), same);
      });
      if (go) router.push(go);
    },
    [router, same, update, worldSlug],
  );

  const close = useCallback(
    (index: number) => {
      let go = null as string | null;
      update((before) => {
        const result = closePanel(before, index, home);
        go = result.go;
        return { ...result.state, currentTab: null };
      });
      if (go) router.push(go);
    },
    [home, router, update],
  );

  const goHome = useCallback(() => {
    setSheet(null);
    update((before) => ({ ...before, side: [], active: 0, focus: false, currentTab: null }));
    router.push(home);
  }, [home, router, update]);

  const pin = useCallback(
    (href: string) =>
      update((before) => {
        const open = [mainRef.current, ...before.side];
        const side = open.filter((one) => !same(one, href) && !same(one, home)).slice(0, 2);
        return pinTab(
          before,
          { href, side: open.some((one) => same(one, href)) ? side : [] },
          same,
        );
      }),
    [home, same, update],
  );

  // Cada pestaña guarda sus paneles: mientras está a la vista, recuerda lo que se abre al lado
  const openTab = useCallback(
    (href: string) => {
      setSheet(null);
      let go = null as string | null;
      update((before) => {
        const tab = before.tabs.find((one) => same(one.href, href));
        if (!tab) return before;
        go = tab.href;
        return { ...before, side: tab.side, active: 0, focus: false, currentTab: tab.href };
      });
      if (go) router.push(go);
    },
    [router, same, update],
  );
  useEffect(() => {
    update((before) => {
      const current = before.currentTab;
      const index = before.tabs.findIndex((tab) => tab.href === current);
      const tab = before.tabs[index];
      if (!tab) return before;
      // Si el principal ya es otra cosa, se salió de la pestaña: queda como estaba
      if (!same(main, tab.href)) return before;
      if (tab.side.join() === before.side.join()) return before;
      const tabs = before.tabs.map((one, i) => (i === index ? { ...one, side: before.side } : one));
      return { ...before, tabs };
    });
  }, [main, same, state.side, update]);

  // Lo que se abre por un enlace cualquiera también cuenta como reciente; en el inicio no queda nada abierto al lado
  useEffect(() => {
    const route = parsePanelHref(worldSlug, main);
    if (!route) return;
    update((before) => {
      if (route.kind === "home") {
        return before.side.length || before.active || before.currentTab
          ? { ...before, side: [], active: 0, focus: false, currentTab: null }
          : before;
      }
      if (before.recents[0] && same(before.recents[0].href, route.href)) return before;
      return addRecent(before, route.href, Date.now(), same);
    });
  }, [main, same, update, worldSlug]);

  const setSection = useCallback((id: SectionId) => {
    setSectionState(id);
    setSheet("list");
  }, []);

  const api = useMemo<WorkspaceApi>(
    () => ({
      worldSlug,
      worldName,
      isGm,
      home,
      main,
      isHome,
      stamp,
      state,
      update,
      open,
      close,
      goHome,
      pin,
      openTab,
      addShortcut: (href) => update((before) => addShortcut(before, href, same)),
      sections,
      section: sections.some((one) => one.id === section) ? section : "wiki",
      setSection,
      card,
      cards,
      sheet,
      setSheet,
    }),
    [
      worldSlug,
      worldName,
      isGm,
      home,
      main,
      isHome,
      stamp,
      state,
      update,
      open,
      close,
      goHome,
      pin,
      openTab,
      same,
      sections,
      section,
      setSection,
      card,
      cards,
      sheet,
    ],
  );
  return <Context.Provider value={api}>{children}</Context.Provider>;
}
