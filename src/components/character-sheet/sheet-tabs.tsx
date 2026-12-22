"use client";

import { BookOpenTextIcon } from "@/components/icons/book-open-text";
import { BackpackIcon } from "@/components/icons/backpack";
import { ChartBarIcon } from "@/components/icons/chart-bar";
import { IdentificationCardIcon } from "@/components/icons/identification-card";
import { NotePencilIcon } from "@/components/icons/note-pencil";
import { PlusIcon } from "@/components/icons/plus";
import { PuzzlePieceIcon } from "@/components/icons/puzzle-piece";
import { SparkleIcon } from "@/components/icons/sparkle";
import { SquaresFourIcon } from "@/components/icons/squares-four";
import { UsersThreeIcon } from "@/components/icons/users-three";
import type { IconComponent } from "@/components/icons/icon";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { es } from "@/i18n/es";
import {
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

const tabClass =
  "text-wiki-muted hover:bg-wiki-hover hover:text-wiki-text aria-selected:text-wiki-text relative flex h-10 shrink-0 items-center gap-[7px] rounded-t-[6px] px-[13px] text-[13.5px] font-semibold whitespace-nowrap aria-selected:after:absolute aria-selected:after:inset-x-2.5 aria-selected:after:-bottom-px aria-selected:after:h-0.5 aria-selected:after:rounded-sm aria-selected:after:bg-wiki-accent";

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
}

function subscribe(onChange: () => void) {
  window.addEventListener(TABS_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(TABS_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function SheetTabs({
  sheetId,
  panels,
  customLabels = {},
  onAddTab = null,
  onAddMinis = null,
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
}) {
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const nameOf = (tab: SheetTabKey) =>
    isCustomTab(tab) ? (customLabels[tab] ?? "") : es.sheets.tabs.names[tab];
  const raw = useSyncExternalStore(
    subscribe,
    () => readStored(sheetId),
    () => null,
  );
  const available = useMemo<SheetTabKey[]>(
    () => [
      ...sheetTabKeys.filter((tab) => tab in panels),
      ...(Object.keys(panels).filter(isCustomTab) as SheetTabKey[]),
    ],
    [panels],
  );
  const state = onlyAvailable(readTabs(raw), available);

  const save = useCallback((next: SheetTabsState) => saveTabs(sheetId, next), [sheetId]);

  const [first, second] = state.panes;
  // La pestaña elegida (también desde la barra de abajo del celular) queda a la vista en la fila
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    const row = nav.current;
    const selected = row?.querySelector<HTMLElement>("[aria-selected=true]");
    if (!row || !selected) return;
    const left = selected.offsetLeft - row.offsetLeft;
    if (left < row.scrollLeft || left + selected.offsetWidth > row.scrollLeft + row.clientWidth)
      row.scrollTo({ left: Math.max(0, left - 24), behavior: "smooth" });
  }, [first, second]);
  const shown = state.panes as SheetTabKey[];
  const others = available.filter((tab) => !shown.includes(tab));
  return (
    <div data-sheet-tabs className="flex scroll-mt-2 flex-col gap-3.5 pane-md:gap-[18px]">
      <div className="bg-wiki-bg/95 sticky top-0 z-10 flex items-end gap-2 border-b border-[color-mix(in_srgb,var(--wiki-panel-border)_60%,transparent)] pt-1">
        <nav
          ref={nav}
          aria-label={es.sheets.tabs.access}
          role="tablist"
          className="flex min-w-0 flex-1 flex-wrap items-center gap-0.5"
        >
          {available.map((tab) => {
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
          {onAddTab &&
            (adding ? (
              <form
                className="ml-1.5 flex items-center gap-1"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!newName.trim()) return;
                  onAddTab(newName);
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
                  className="border-wiki-border bg-wiki-bg rounded-wiki w-36 border px-2 py-1 text-sm"
                />
                <button type="submit" className="text-wiki-link text-sm hover:underline">
                  {es.sheets.customTabs.create}
                </button>
                {onAddMinis && (
                  <button
                    type="button"
                    onClick={() => {
                      onAddMinis();
                      setAdding(false);
                    }}
                    className="text-wiki-link text-sm whitespace-nowrap hover:underline"
                  >
                    {es.sheets.customTabs.addMinis}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setAdding(false)}
                  className="text-wiki-muted text-sm hover:underline"
                >
                  {es.sheets.customTabs.cancel}
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setAdding(true)}
                title={es.sheets.customTabs.add}
                className="border-wiki-border text-wiki-muted hover:text-wiki-text hover:border-wiki-focus rounded-wiki mb-1 ml-1.5 flex h-[30px] shrink-0 items-center gap-1.5 border border-dashed px-2.5 text-[13.5px] font-semibold whitespace-nowrap"
              >
                <PlusIcon size={16} aria-hidden />
                {es.sheets.tabs.addTab}
              </button>
            ))}
        </nav>
        {second ? (
          <button
            type="button"
            onClick={() => save(unsplit(state))}
            className="text-wiki-link hidden pb-2 text-sm whitespace-nowrap hover:underline pane-md:block"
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
              className="border-wiki-border bg-wiki-bg text-wiki-muted rounded-wiki mb-1.5 hidden max-w-28 border px-1.5 py-1 text-xs pane-xl:block"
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

      <div className={second ? "grid gap-4 pane-md:grid-cols-2" : "grid gap-4"}>
        {state.open.map((tab) => {
          const shown = tab === first || tab === second;
          // Con dos paneles, en el celular se ve solo el último elegido
          const onlyOnPc = second && tab === first;
          return (
            <div
              key={tab}
              role="tabpanel"
              aria-label={nameOf(tab)}
              data-sheet-pane={tab}
              hidden={!shown}
              style={shown ? { order: tab === first ? 0 : 1 } : undefined}
              className={`min-w-0 ${onlyOnPc ? "hidden pane-md:block" : ""}`}
            >
              {panels[tab]}
            </div>
          );
        })}
      </div>
    </div>
  );
}
