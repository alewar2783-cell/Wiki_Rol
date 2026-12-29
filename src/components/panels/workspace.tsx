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
import { type WorldMenu, withMenu } from "@/lib/panels/menu";
import {
  besideSlot,
  canSitBeside,
  isSheetPart,
  parsePanelHref,
  samePanel,
} from "@/lib/panels/routes";
import { belongsTo, screenSection, sectionHref, startSection } from "@/lib/panels/sections";
import {
  addRecent,
  addShortcut,
  closePanel,
  MAX_SIDE,
  emptyWorkspace,
  openPanel,
  pinTab,
  readWorkspace,
  rememberSection,
  restoreSection,
  type Workspace,
} from "@/lib/panels/workspace";
import { sheetPath } from "@/lib/sheet-path";
import { useWorldMenu } from "./use-world-menu";

type WorkspaceApi = {
  worldSlug: string;
  worldName: string;
  isGm: boolean;
  /** Quien usa la app. */
  userId: string;
  /** De quién es lo guardado en este dispositivo que se puede mostrar al instante; null con «Ver como…». */
  savedFor: string | null;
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
  /** Abrir al lado del panel `from`. */
  /** El GM está mirando con «Ver como…». */
  viewingAs: boolean;
  openBeside: (href: string, from: number) => void;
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
  /** El árbol del mundo: llega después de la página (T8). null mientras no está. */
  menu: WorldMenu | null;
  /** No se pudo traer el menú. */
  menuFailed: boolean;
  retryMenu: () => void;
  /** Lo que hay en pantalla necesita las tarjetas de todas las páginas: se pide ya. */
  needMenu: () => void;
  /** El nombre de la página abierta, para mostrarlo hasta que llegue el menú. */
  know: (card: Card) => void;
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

/** Para lo que también se dibuja fuera de un mundo: null si no hay mesa. */
export const useOptionalWorkspace = () => useContext(Context);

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
  viewingAs,
  stamp,
  menuKey,
  sections: baseSections,
  cards: baseCards,
  children,
}: {
  worldSlug: string;
  worldName: string;
  isGm: boolean;
  /** Cada cuenta tiene su mesa, aunque compartan navegador. */
  userId: string;
  viewingAs: boolean;
  stamp: string;
  menuKey: string;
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

  const [section, setSectionState] = useState<SectionId>(() => startSection(worldSlug, main));
  // Llegar por un enlace a la pantalla de un apartado también lo marca en la barra
  const [lastMain, setLastMain] = useState(main);
  if (lastMain !== main) {
    setLastMain(main);
    const own = screenSection(worldSlug, main);
    if (own) setSectionState(own);
  }
  const [sheet, setSheet] = useState<"list" | "dock" | "more" | null>(null);
  // Las hojas del celular guardan el foco mientras están abiertas (sheet-focus.ts)
  useEffect(() => {
    if (!sheet) return;
    const before = document.activeElement;
    const held = import("./sheet-focus").then((m) =>
      m.holdFocus(sheet, before, () => setSheet(null)),
    );
    return () => void held.then((release) => release());
  }, [sheet]);
  const same = useCallback((a: string, b: string) => samePanel(worldSlug, a, b), [worldSlug]);

  const [asked, setAsked] = useState(false);
  const needMenu = useCallback(() => setAsked(true), []);
  // En el celular también hace falta con pestañas o paneles guardados: hay que nombrarlos
  const { menu, failed, retry } = useWorldMenu({
    worldSlug,
    menuKey,
    stamp,
    needed: asked || isHome || sheet !== null || state.tabs.length > 0 || state.side.length > 0,
  });
  const { cards, sections } = useMemo(
    () =>
      menu
        ? withMenu(worldSlug, menu, baseCards, baseSections)
        : { cards: baseCards, sections: baseSections },
    [menu, worldSlug, baseCards, baseSections],
  );
  const [known, setKnown] = useState<Card | null>(null);

  const byKey = useMemo(() => {
    const map = new Map<string, Card>();
    for (const card of cards) {
      const route = parsePanelHref(worldSlug, card.href);
      if (route && !map.has(route.key)) map.set(route.key, card);
    }
    return map;
  }, [cards, worldSlug]);
  const card = useCallback(
    (href: string) =>
      byKey.get(parsePanelHref(worldSlug, href)?.key ?? "") ??
      (!menu && known && samePanel(worldSlug, known.href, href) ? known : null),
    [byKey, worldSlug, menu, known],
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
        // Una dirección linda sigue enseguida en la del código: esa es la que se recuerda
        // Un objeto suelto tampoco: lo reciente es su ficha
        if (route.named || isSheetPart(route)) return result.state;
        return addRecent(result.state, route.href, Date.now(), same);
      });
      if (go) router.push(go);
    },
    [router, same, update, worldSlug],
  );

  const openBeside = useCallback(
    (href: string, from: number) => {
      const { side } = readWorkspace(readRaw(key));
      open(href, besideSlot(worldSlug, [mainRef.current, ...side], from, href, MAX_SIDE));
    },
    [key, open, worldSlug],
  );

  const close = useCallback(
    (index: number) => {
      let go = null as string | null;
      update((before) => {
        const result = closePanel(before, index, home);
        go = result.go;
        // Cerrar la última ventana deja el centro vacío (acciones o accesos), no el inicio del mundo
        const lastOne = index === 0 && before.side.length === 0;
        return { ...result.state, currentTab: null, empty: lastOne };
      });
      if (go) router.push(go);
    },
    [home, router, update],
  );

  const goHome = useCallback(() => {
    setSheet(null);
    setSectionState("wiki");
    update((before) => ({
      ...before,
      side: [],
      active: 0,
      focus: false,
      currentTab: null,
      empty: false,
    }));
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
    if (!route || route.named || isSheetPart(route)) return;
    update((before) => {
      if (route.kind === "home") {
        return before.side.length || before.active || before.currentTab
          ? { ...before, side: [], active: 0, focus: false, currentTab: null }
          : before;
      }
      // Algo se abrió: el centro ya no está vacío
      const shown = before.empty ? { ...before, empty: false } : before;
      if (shown.recents[0] && same(shown.recents[0].href, route.href)) return shown;
      return addRecent(shown, route.href, Date.now(), same);
    });
  }, [main, same, update, worldSlug]);

  const sectionRef = useRef(section);
  useEffect(() => {
    sectionRef.current = section;
  }, [section]);
  const cardRef = useRef(card);
  useEffect(() => {
    cardRef.current = card;
  }, [card]);

  // Tocar un apartado abre su pantalla. En PC, al cambiar de uno a otro, se guardan las ventanas y vuelven las que tenía;
  // tocarlo de nuevo lleva a su pantalla. En el celular, la Wiki abre su lista, y los demás también si
  // su pantalla ya está a la vista.
  const setSection = useCallback(
    (id: SectionId) => {
      const previous = sectionRef.current;
      const current = mainRef.current;
      const atHome = parsePanelHref(worldSlug, current)?.kind === "home";
      const screen = sectionHref(worldSlug, id);
      setSectionState(id);
      if (!window.matchMedia("(min-width: 768px)").matches) {
        const listed = id === "wiki" || same(current, screen);
        if (listed) setSheet("list");
        else open(screen, 0);
        return;
      }
      if (id === previous) {
        open(screen, 0);
        return;
      }
      let go = null as string | null;
      update((before) => {
        const shown = atHome ? null : current;
        const saved = rememberSection(before, previous, shown, shown ? before.side : []);
        const back = restoreSection(saved, id, (href) => {
          // Un objeto no está en la lista del servidor: vale mientras esté su ficha
          const route = parsePanelHref(worldSlug, href);
          const listed = isSheetPart(route) ? sheetPath(worldSlug, route?.id ?? "") : href;
          return cardRef.current(listed) !== null && belongsTo(worldSlug, id, href);
        });
        if (!back) {
          go = screen;
          return { ...saved, side: [], active: 0, focus: false, currentTab: null, empty: false };
        }
        go = back.main;
        return {
          ...saved,
          side: back.side,
          active: 0,
          focus: false,
          currentTab: null,
          empty: false,
        };
      });
      if (go) router.push(go);
    },
    [open, router, same, update, worldSlug],
  );

  const api = useMemo<WorkspaceApi>(
    () => ({
      worldSlug,
      worldName,
      isGm,
      userId,
      savedFor: viewingAs ? null : userId,
      home,
      main,
      isHome,
      stamp,
      state,
      update,
      open,
      openBeside,
      close,
      viewingAs,
      goHome,
      pin,
      openTab,
      addShortcut: (href) => update((before) => addShortcut(before, href, same)),
      sections,
      section: sections.some((one) => one.id === section) ? section : "wiki",
      setSection,
      card,
      cards,
      menu,
      menuFailed: failed,
      retryMenu: retry,
      needMenu,
      know: setKnown,
      sheet,
      setSheet,
    }),
    [
      worldSlug,
      worldName,
      isGm,
      userId,
      viewingAs,
      home,
      main,
      isHome,
      stamp,
      state,
      update,
      open,
      openBeside,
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
      menu,
      failed,
      retry,
      needMenu,
      sheet,
    ],
  );
  return <Context.Provider value={api}>{children}</Context.Provider>;
}
