import { z } from "zod";

// Las pestañas de una ficha: cuáles están abiertas y cuáles se ven (hasta dos, en PC). Se recuerdan
// en cada dispositivo; lo guardado puede venir roto o ser de una versión vieja.

export const sheetTabKeys = [
  "resumen",
  "trasfondo",
  "stats",
  "habilidades",
  "inventario",
  "minifichas",
  "diario",
  "notas",
] as const;
export type FixedTabKey = (typeof sheetTabKeys)[number];
/** Una pestaña que armó el jugador con bloques: «custom:» y el id de la pestaña. */
export type CustomTabKey = `custom:${string}`;
/** La habilidad u objeto abierto: una pestaña que dura lo que dure en la dirección; no se guarda. */
export const DETAIL_TAB = "abierta";
export type SheetTabKey = FixedTabKey | CustomTabKey | typeof DETAIL_TAB;

export const customTabKey = (id: string): CustomTabKey => `custom:${id}`;
export const isCustomTab = (key: string): key is CustomTabKey => key.startsWith("custom:");

const tabKeySchema = z.union([z.enum(sheetTabKeys), z.templateLiteral(["custom:", z.uuid()])]);

export type SheetTabsState = {
  open: SheetTabKey[];
  panes: [SheetTabKey] | [SheetTabKey, SheetTabKey];
};

export const DEFAULT_TABS: SheetTabsState = { open: ["resumen"], panes: ["resumen"] };

const storedTabs = z.object({
  open: z.array(tabKeySchema).min(1),
  panes: z.union([z.tuple([tabKeySchema]), z.tuple([tabKeySchema, tabKeySchema])]),
});

export function tabsStorageKey(sheetId: string): string {
  return `wiki-sheet-tabs:${sheetId}`;
}

export function readTabs(raw: string | null): SheetTabsState {
  if (!raw) return DEFAULT_TABS;
  let parsed;
  try {
    parsed = storedTabs.safeParse(JSON.parse(raw));
  } catch {
    return DEFAULT_TABS;
  }
  if (!parsed.success) return DEFAULT_TABS;
  const { open, panes } = parsed.data;
  const consistent =
    new Set(open).size === open.length &&
    panes.every((pane) => open.includes(pane)) &&
    panes[0] !== panes[1];
  return consistent ? { open, panes } : DEFAULT_TABS;
}

/** Abre la pestaña y la muestra: con dos paneles, en el segundo. */
export function openTab(state: SheetTabsState, tab: SheetTabKey): SheetTabsState {
  const open = state.open.includes(tab) ? state.open : [...state.open, tab];
  if ((state.panes as SheetTabKey[]).includes(tab)) return { open, panes: state.panes };
  const [first, second] = state.panes;
  return { open, panes: second ? [first, tab] : [tab] };
}

/** La última pestaña abierta no se cierra: siempre hay algo a la vista. */
export function closeTab(state: SheetTabsState, tab: SheetTabKey): SheetTabsState {
  const open = state.open.filter((other) => other !== tab);
  const [firstOpen] = open;
  if (!firstOpen) return state;
  const [first, second] = state.panes.filter((pane) => pane !== tab);
  if (!first) return { open, panes: [firstOpen] };
  return { open, panes: second ? [first, second] : [first] };
}

/** Muestra la pestaña al lado de la primera. */
export function splitTab(state: SheetTabsState, tab: SheetTabKey): SheetTabsState {
  const [first] = state.panes;
  if (tab === first) return state;
  const open = state.open.includes(tab) ? state.open : [...state.open, tab];
  return { open, panes: [first, tab] };
}

/** Vuelve a un panel, el último que se eligió. */
export function unsplit(state: SheetTabsState): SheetTabsState {
  const [first, second] = state.panes;
  return { open: state.open, panes: [second ?? first] };
}

/** Saca lo que quien mira no tiene: otra persona pudo usar este navegador. */
export function onlyAvailable(
  state: SheetTabsState,
  available: readonly SheetTabKey[],
): SheetTabsState {
  const open = state.open.filter((tab) => available.includes(tab));
  const [first, second] = state.panes.filter((tab) => available.includes(tab));
  if (!first) return DEFAULT_TABS;
  if (open.length === state.open.length && second === state.panes[1]) return state;
  return { open, panes: second ? [first, second] : [first] };
}

/**
 * Lo que se guarda de un estado que tiene abierta la habilidad u objeto: sin esa pestaña. Si era lo
 * único a la vista, queda lo que estaba antes, así al cerrarla se vuelve ahí.
 */
export function withoutDetail(state: SheetTabsState, previous: SheetTabsState): SheetTabsState {
  const open = state.open.filter((tab) => tab !== DETAIL_TAB);
  const [first, second] = state.panes.filter((tab) => tab !== DETAIL_TAB);
  if (!first) return previous;
  return { open, panes: second ? [first, second] : [first] };
}
