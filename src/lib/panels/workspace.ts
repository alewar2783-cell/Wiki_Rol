import { z } from "zod";

// La mesa de trabajo de cada persona en un mundo: qué paneles tiene al lado, sus pestañas, sus accesos y lo último que
// abrió. Se guarda en su navegador: son solo direcciones, nunca títulos ni textos (los pone la lista que manda el servidor,
// así algo que el GM oculta desaparece también de acá).

/** El principal y dos al lado: más no entran con un ancho de lectura cómodo. */
export const MAX_SIDE = 2;
const MAX_TABS = 12;
const MAX_SHORTCUTS = 20;
const MAX_RECENTS = 12;

const tab = z.object({ href: z.string(), side: z.array(z.string()).max(MAX_SIDE) });

const schema = z.object({
  side: z.array(z.string()).max(MAX_SIDE).catch([]),
  /** El panel activo: 0 es el principal. Lo que se elige en la lista se abre en él. */
  active: z.number().int().min(0).catch(0),
  /** Ver solo el activo. */
  focus: z.boolean().catch(false),
  /** null: según el ancho de la pantalla. */
  list: z.boolean().nullable().catch(null),
  dock: z.boolean().nullable().catch(null),
  dockTab: z.enum(["dice", "shortcuts"]).catch("dice"),
  tabs: z.array(tab).max(MAX_TABS).catch([]),
  currentTab: z.string().nullable().catch(null),
  shortcuts: z.array(z.string()).max(MAX_SHORTCUTS).catch([]),
  recents: z
    .array(z.object({ href: z.string(), at: z.number() }))
    .max(MAX_RECENTS)
    .catch([]),
  sort: z.enum(["manual", "az", "recent"]).catch("manual"),
});

export type Workspace = z.infer<typeof schema>;
export type WorkspaceTab = z.infer<typeof tab>;

export const emptyWorkspace: Workspace = schema.parse({});

export function readWorkspace(raw: string | null): Workspace {
  if (!raw) return emptyWorkspace;
  try {
    const parsed = schema.safeParse(JSON.parse(raw));
    return parsed.success ? normalize(parsed.data) : emptyWorkspace;
  } catch {
    return emptyWorkspace;
  }
}

/** El activo siempre es un panel que existe, y «ver solo este» solo tiene sentido con más de uno. */
export function normalize(state: Workspace): Workspace {
  const active = Math.min(state.active, state.side.length);
  const focus = state.focus && state.side.length > 0;
  return active === state.active && focus === state.focus ? state : { ...state, active, focus };
}

type Same = (a: string, b: string) => boolean;

/**
 * Abrir algo. `at`: en qué panel; "beside": uno nuevo al lado (si no hay lugar, reemplaza al último).
 * `main` es la dirección del panel principal: la maneja el navegador, por eso cuando toca cambiarla se devuelve `go`.
 */
export function openPanel(
  state: Workspace,
  main: string,
  href: string,
  at: number | "beside",
  same: Same,
): { state: Workspace; go: string | null } {
  const index = [main, ...state.side].findIndex((open) => same(open, href));
  if (index >= 0) {
    // Ya está abierto: se marca, y toma la dirección nueva (puede traer otro filtro)
    const side = state.side.map((open, i) => (i + 1 === index ? href : open));
    const focus = state.focus && state.active === index;
    return { state: { ...state, side, active: index, focus }, go: index === 0 ? href : null };
  }
  const target = at === "beside" ? state.side.length + 1 : Math.min(at, state.side.length);
  if (target === 0) return { state: { ...state, active: 0 }, go: href };
  const slot = Math.min(target, MAX_SIDE);
  const side = [...state.side];
  side[slot - 1] = href;
  const focus = at === "beside" ? false : state.focus;
  return { state: { ...state, side, active: slot, focus }, go: null };
}

/** Cerrar un panel. Si es el principal, el primero de al lado toma su lugar; si no queda ninguno, se vuelve al inicio. */
export function closePanel(
  state: Workspace,
  index: number,
  home: string,
): { state: Workspace; go: string | null } {
  const side = state.side.filter((_, i) => i + 1 !== (index === 0 ? 1 : index));
  const active = state.active > index ? state.active - 1 : Math.min(state.active, side.length);
  return {
    state: normalize({ ...state, side, active, focus: false }),
    go: index === 0 ? (state.side[0] ?? home) : null,
  };
}

export function addRecent(state: Workspace, href: string, at: number, same: Same): Workspace {
  const rest = state.recents.filter((item) => !same(item.href, href));
  return { ...state, recents: [{ href, at }, ...rest].slice(0, MAX_RECENTS) };
}

export function pinTab(state: Workspace, entry: WorkspaceTab, same: Same): Workspace {
  if (state.tabs.some((item) => same(item.href, entry.href))) {
    return { ...state, currentTab: entry.href };
  }
  return { ...state, tabs: [...state.tabs, entry].slice(-MAX_TABS), currentTab: entry.href };
}

export function addShortcut(state: Workspace, href: string, same: Same): Workspace {
  if (state.shortcuts.some((item) => same(item, href))) return state;
  return { ...state, shortcuts: [...state.shortcuts, href].slice(-MAX_SHORTCUTS) };
}

/** Cambia de lugar un elemento de una lista (accesos y pestañas). */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  const item = list[from];
  if (item === undefined || to < 0 || to >= list.length) return list;
  const next = list.filter((_, i) => i !== from);
  next.splice(to, 0, item);
  return next;
}
