"use client";

import { BookOpenTextIcon } from "@/components/icons/book-open-text";
import { BackpackIcon } from "@/components/icons/backpack";
import { CaretLeftIcon } from "@/components/icons/caret-left";
import { CaretRightIcon } from "@/components/icons/caret-right";
import { ChartBarIcon } from "@/components/icons/chart-bar";
import { IdentificationCardIcon } from "@/components/icons/identification-card";
import { NotePencilIcon } from "@/components/icons/note-pencil";
import { PlusIcon } from "@/components/icons/plus";
import { PuzzlePieceIcon } from "@/components/icons/puzzle-piece";
import { SparkleIcon } from "@/components/icons/sparkle";
import { SquaresFourIcon } from "@/components/icons/squares-four";
import { UsersThreeIcon } from "@/components/icons/users-three";
import { XIcon } from "@/components/icons/x";
import Link from "next/link";
import type { IconComponent } from "@/components/icons/icon";
import {
  type ReactNode,
  type RefObject,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { es } from "@/i18n/es";
import { onTabKeys } from "@/lib/tab-keys";
import {
  DETAIL_TAB,
  onlyAvailable,
  openTab,
  readTabs,
  isCustomTab,
  type SheetTabKey,
  type SheetTabsState,
  sheetTabKeys,
  splitTab,
  tabsStorageKey,
  unsplit,
  withoutDetail,
} from "@/lib/sheets/tabs";

// Las subpáginas de la ficha se abren como pestañas. Se recuerdan en este dispositivo; en PC se
// pueden ver dos al lado, y en el celular se ve la última elegida. Las pestañas abiertas siguen
// montadas aunque no se vean: lo que estabas escribiendo no se pierde al cambiar.

const TAB_ICONS: Record<(typeof sheetTabKeys)[number], IconComponent> = {
  resumen: SquaresFourIcon,
  trasfondo: IdentificationCardIcon,
  stats: ChartBarIcon,
  habilidades: SparkleIcon,
  inventario: BackpackIcon,
  minifichas: UsersThreeIcon,
  diario: BookOpenTextIcon,
  notas: NotePencilIcon,
};

const TABS_EVENT = "wiki-sheet-tabs-changed";
const PICKED_EVENT = "wiki-sheet-tab-picked";

/** La habilidad u objeto abierto: una pestaña más, que existe mientras la dirección la pida. */
export type SheetDetail = {
  id: string;
  label: string;
  icon: IconComponent;
  /** El enlace que la abre: volver a tocarlo la trae a la vista. */
  href: string;
  closeHref: string;
  content: ReactNode;
};

const pill =
  "flex h-8 shrink-0 items-center gap-[7px] rounded-full border px-[13px] text-[13.5px] font-bold whitespace-nowrap pointer-coarse:h-11";
const tabClass = `${pill} text-wiki-muted hover:bg-wiki-hover hover:text-wiki-text aria-selected:bg-wiki-selected aria-selected:text-wiki-text aria-selected:border-wiki-glass-line-strong border-transparent`;

/** Lo que quien mira tiene, en el orden de la fila. */
function availableTabs(panels: Partial<Record<SheetTabKey, unknown>>): SheetTabKey[] {
  return [
    ...sheetTabKeys.filter((tab) => tab in panels),
    ...(Object.keys(panels).filter(isCustomTab) as SheetTabKey[]),
  ];
}

function readStored(sheetId: string): string | null {
  try {
    return localStorage.getItem(tabsStorageKey(sheetId));
  } catch {
    return null; // navegador sin almacenamiento: se abre Stats
  }
}

function saveTabs(sheetId: string, next: SheetTabsState) {
  try {
    localStorage.setItem(tabsStorageKey(sheetId), JSON.stringify(next));
  } catch {
    // sin almacenamiento no hay memoria, y por lo tanto tampoco se cambia de pestaña
  }
  window.dispatchEvent(new Event(TABS_EVENT));
}

/** Abre una pestaña desde afuera de las pestañas. */
export function showSheetTab(sheetId: string, tab: SheetTabKey) {
  saveTabs(sheetId, openTab(readTabs(readStored(sheetId)), tab));
  window.dispatchEvent(new CustomEvent(PICKED_EVENT, { detail: { sheetId, tab } }));
}

function subscribe(onChange: () => void) {
  window.addEventListener(TABS_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(TABS_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** Si el Resumen está a la vista: afuera de él, la cabecera de la ficha va chica. */
export function useSummaryShown(
  sheetId: string,
  panels: Partial<Record<SheetTabKey, unknown>>,
): boolean {
  const raw = useSyncExternalStore(
    subscribe,
    () => readStored(sheetId),
    () => null,
  );
  const { panes } = onlyAvailable(readTabs(raw), availableTabs(panels));
  return (panes as SheetTabKey[]).includes("resumen");
}

/** Cuánto queda escondido a cada lado de la fila, para ofrecer las flechas. */
function useRowEdges(row: RefObject<HTMLElement | null>) {
  const [edges, setEdges] = useState({ left: false, right: false });
  const measure = () => {
    const node = row.current;
    if (!node) return;
    const left = node.scrollLeft > 4;
    const right = node.scrollLeft + node.clientWidth < node.scrollWidth - 4;
    setEdges((now) => (now.left === left && now.right === right ? now : { left, right }));
  };
  useEffect(() => {
    const node = row.current;
    if (!node) return;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    for (const tab of node.querySelectorAll("button")) observer.observe(tab);
    return () => observer.disconnect();
  });
  return { edges, measure };
}

export function SheetTabs({
  sheetId,
  panels,
  customLabels = {},
  onAddTab = null,
  onAddMinis = null,
  detail = null,
}: {
  sheetId: string;
  /** Lo que quien mira tiene: lo que no está, no se ofrece. */
  panels: Partial<Record<SheetTabKey, ReactNode>>;
  /** Los nombres de las pestañas propias, por clave. */
  customLabels?: Partial<Record<SheetTabKey, string>>;
  /** Crea una pestaña propia; nulo si quien mira no puede. */
  onAddTab?: ((name: string) => void) | null;
  /** Prende la pestaña Mini-fichas (apagada de entrada); nulo si ya está o no se puede. */
  onAddMinis?: (() => void) | null;
  /** La habilidad u objeto abierto, si la dirección pide uno. */
  detail?: SheetDetail | null;
}) {
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const nameOf = (tab: SheetTabKey) =>
    tab === DETAIL_TAB
      ? (detail?.label ?? "")
      : isCustomTab(tab)
        ? (customLabels[tab] ?? "")
        : es.sheets.tabs.names[tab];
  const raw = useSyncExternalStore(
    subscribe,
    () => readStored(sheetId),
    () => null,
  );
  const kept = useMemo(() => availableTabs(panels), [panels]);
  const stored = onlyAvailable(readTabs(raw), kept);
  const detailId = detail?.id ?? null;
  const available: SheetTabKey[] = detailId ? [...kept, DETAIL_TAB] : kept;
  // Dónde está la pestaña abierta vive solo en memoria: lo guardado nunca la incluye, así que al
  // cerrarla se ve lo que había antes
  const [overlay, setOverlay] = useState<{ id: string; state: SheetTabsState } | null>(null);
  if (!detailId && overlay) setOverlay(null);
  const state = !detailId
    ? stored
    : overlay?.id === detailId
      ? onlyAvailable(overlay.state, available)
      : openTab(stored, DETAIL_TAB);

  const save = (next: SheetTabsState) => {
    saveTabs(sheetId, detailId ? withoutDetail(next, stored) : next);
    if (detailId) setOverlay({ id: detailId, state: next });
  };

  // Una pestaña elegida desde afuera (la barra del celular) o volver a tocar lo ya abierto
  const href = detail?.href ?? null;
  useEffect(() => {
    if (!detailId) return;
    const pick = (tab: SheetTabKey) =>
      setOverlay((now) => ({
        id: detailId,
        state: openTab(
          now?.id === detailId ? now.state : openTab(readTabs(readStored(sheetId)), DETAIL_TAB),
          tab,
        ),
      }));
    const onPicked = (event: Event) => {
      const picked = (event as CustomEvent<{ sheetId: string; tab: SheetTabKey }>).detail;
      if (picked.sheetId === sheetId) pick(picked.tab);
    };
    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
      const link = (event.target as Element | null)?.closest("a[href]");
      if (link?.getAttribute("href") === href) pick(DETAIL_TAB);
    };
    window.addEventListener(PICKED_EVENT, onPicked);
    window.addEventListener("click", onClick, { capture: true });
    return () => {
      window.removeEventListener(PICKED_EVENT, onPicked);
      window.removeEventListener("click", onClick, { capture: true });
    };
  }, [detailId, href, sheetId]);

  const [first, second] = state.panes;
  // La pestaña elegida (también desde la barra de abajo del celular) queda a la vista en la fila
  const nav = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = nav.current;
    const selected = row?.querySelector<HTMLElement>("[aria-selected=true]");
    if (!row || !selected) return;
    // En el medio: así se ve que hay más pestañas a los dos lados
    const left = selected.offsetLeft - (row.clientWidth - selected.offsetWidth) / 2;
    row.scrollTo({ left: Math.max(0, left), behavior: "smooth" });
  }, [first, second]);
  const { edges, measure } = useRowEdges(nav);
  // Al abrir una habilidad u objeto, su pestaña queda a la vista aunque se estuviera más abajo
  const root = useRef<HTMLDivElement>(null);
  const detailShown = (state.panes as SheetTabKey[]).includes(DETAIL_TAB);
  useEffect(() => {
    if (!detailShown) return;
    const box = root.current?.getBoundingClientRect();
    if (box && (box.top < 0 || box.top > innerHeight / 2)) {
      root.current?.scrollIntoView({ block: "start" });
    }
  }, [detailShown, detailId]);
  const sentinel = useRef<HTMLDivElement>(null);
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    if (!sentinel.current) return;
    const observer = new IntersectionObserver(([entry]) =>
      setStuck(
        entry ? !entry.isIntersecting && entry.boundingClientRect.top < innerHeight / 2 : false,
      ),
    );
    observer.observe(sentinel.current);
    return () => observer.disconnect();
  }, []);
  const slide = (direction: 1 | -1) => {
    const row = nav.current;
    row?.scrollBy({ left: direction * row.clientWidth * 0.7, behavior: "smooth" });
  };
  const arrow = (direction: 1 | -1) => {
    const Icon = direction === 1 ? CaretRightIcon : CaretLeftIcon;
    return (
      // Con el teclado no hace falta: la pestaña con foco se corre sola a la vista
      <button
        type="button"
        aria-hidden
        tabIndex={-1}
        onClick={() => slide(direction)}
        className={`text-wiki-muted hover:text-wiki-text absolute inset-y-0 z-[1] hidden w-6 place-items-center pointer-fine:grid ${direction === 1 ? "right-0" : "left-0"}`}
      >
        <Icon size={16} />
      </button>
    );
  };
  const mask = `linear-gradient(90deg, ${edges.left ? "transparent 20px, #000 56px" : "#000 0"}, ${
    edges.right ? "#000 calc(100% - 56px), transparent calc(100% - 20px)" : "#000 100%"
  })`;
  const shown = state.panes as SheetTabKey[];
  const others = available.filter((tab) => !shown.includes(tab));
  return (
    <div ref={root} data-sheet-tabs className="flex scroll-mt-2 flex-col gap-3.5">
      <div ref={sentinel} aria-hidden className="-mb-3.5 h-px" />
      {/* En PC la fila acompaña al bajar; solo entonces lleva fondo, para que se lea sobre lo que pasa */}
      <div
        className={`flex items-center gap-2 pane-md:sticky pane-md:top-1 pane-md:z-10 ${
          stuck
            ? "pane-md:wiki-float pane-md:bg-wiki-canvas pane-md:-mx-1.5 pane-md:rounded-full pane-md:p-1"
            : ""
        }`}
      >
        <div className="relative min-w-0 flex-1">
          {edges.left && arrow(-1)}
          {/* Una sola fila: lo que no entra se corre de costado. El «!» hace falta: la regla general de
              globals.css para las barras de desplazamiento va fuera de las capas y les gana a las utilidades */}
          <div
            ref={nav}
            onScroll={measure}
            style={{ maskImage: mask }}
            className="relative flex items-center gap-1 overflow-x-auto [scrollbar-width:none]!"
          >
            {/* Adentro van solo las pestañas: lo demás de la fila (cerrar, agregar) no es una */}
            <div
              role="tablist"
              aria-label={es.sheets.tabs.access}
              onKeyDown={onTabKeys}
              className="contents"
            >
              {kept.map((tab) => {
                if (tab === DETAIL_TAB) return null;
                const Icon = isCustomTab(tab) ? PuzzlePieceIcon : TAB_ICONS[tab];
                return (
                  <button
                    key={tab}
                    type="button"
                    role="tab"
                    aria-selected={shown.includes(tab)}
                    onClick={() => save(openTab(state, tab))}
                    className={tabClass}
                  >
                    <Icon size={18} aria-hidden />
                    {nameOf(tab)}
                  </button>
                );
              })}
              {detail && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={detailShown}
                  onClick={() => save(openTab(state, DETAIL_TAB))}
                  className={`${tabClass} pr-2`}
                >
                  <detail.icon size={18} aria-hidden />
                  <span className="max-w-48 truncate">{detail.label}</span>
                </button>
              )}
            </div>
            {detail && (
              <Link
                href={detail.closeHref}
                scroll={false}
                aria-label={es.sheets.tabs.closeNamed(detail.label)}
                className="text-wiki-muted hover:text-wiki-text hover:bg-wiki-hover -ml-1 grid size-8 shrink-0 place-items-center rounded-full pointer-coarse:size-11"
              >
                <XIcon size={14} aria-hidden />
              </Link>
            )}
            {onAddTab && (
              <button
                type="button"
                aria-expanded={adding}
                onClick={() => setAdding(!adding)}
                title={es.sheets.customTabs.add}
                className={`${pill} border-wiki-glass-line-strong text-wiki-muted hover:text-wiki-text hover:border-wiki-focus border-dashed`}
              >
                <PlusIcon size={16} aria-hidden />
                {es.sheets.tabs.addTab}
              </button>
            )}
          </div>
          {edges.right && arrow(1)}
        </div>
        {second ? (
          <button
            type="button"
            onClick={() => save(unsplit(state))}
            className="btn btn-sm hidden shrink-0 pane-md:inline-flex"
          >
            {es.sheets.tabs.unsplit}
          </button>
        ) : (
          others.length > 0 && (
            <select
              aria-label={es.sheets.tabs.splitPick}
              value=""
              onChange={(event) => {
                if (event.target.value) save(splitTab(state, event.target.value as SheetTabKey));
              }}
              className="border-wiki-glass-line bg-wiki-control text-wiki-muted hidden h-8 max-w-32 shrink-0 rounded-full border px-2.5 text-xs font-semibold pane-xl:block"
            >
              <option value="">{es.sheets.tabs.splitPick}</option>
              {others.map((tab) => (
                <option key={tab} value={tab}>
                  {nameOf(tab)}
                </option>
              ))}
            </select>
          )
        )}
      </div>
      {onAddTab && adding && (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (!newName.trim()) return;
            onAddTab?.(newName);
            setNewName("");
            setAdding(false);
          }}
        >
          <input
            autoFocus
            aria-label={es.sheets.customTabs.newName}
            placeholder={es.sheets.customTabs.newName}
            value={newName}
            maxLength={40}
            onChange={(event) => setNewName(event.target.value)}
            className="border-wiki-glass-line bg-wiki-bg/45 rounded-wiki h-8 w-44 border px-2.5 text-sm pointer-coarse:h-11"
          />
          <button type="submit" className="btn btn-sm">
            {es.sheets.customTabs.create}
          </button>
          {onAddMinis && (
            <button
              type="button"
              onClick={() => {
                onAddMinis();
                setAdding(false);
              }}
              className="btn btn-sm"
            >
              {es.sheets.customTabs.addMinis}
            </button>
          )}
          <button type="button" onClick={() => setAdding(false)} className="btn btn-sm btn-quiet">
            {es.sheets.customTabs.cancel}
          </button>
        </form>
      )}

      <div className={second ? "grid gap-4 pane-md:grid-cols-2" : "grid gap-4"}>
        {state.open.map((tab) => {
          const shown = tab === first || tab === second;
          // Con dos paneles, en el celular se ve solo el último elegido
          const onlyOnPc = second && tab === first;
          return (
            <div
              key={tab === DETAIL_TAB ? `${tab}:${detailId}` : tab}
              role="tabpanel"
              aria-label={nameOf(tab)}
              data-sheet-pane={tab}
              hidden={!shown}
              style={shown ? { order: tab === first ? 0 : 1 } : undefined}
              className={`min-w-0 ${onlyOnPc ? "hidden pane-md:block" : ""}`}
            >
              {tab === DETAIL_TAB ? detail?.content : panels[tab]}
            </div>
          );
        })}
      </div>
    </div>
  );
}
