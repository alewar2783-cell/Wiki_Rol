"use client";

import { BookOpenTextIcon } from "@/components/icons/book-open-text";
import { ColumnsIcon } from "@/components/icons/columns";
import { XIcon } from "@/components/icons/x";
import Link from "next/link";
import { type ReactNode, useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { es } from "@/i18n/es";
import {
  closeTab,
  onlyAvailable,
  openTab,
  readTabs,
  customTabKey,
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

const TABS_EVENT = "wiki-sheet-tabs-changed";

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
  journalHref,
  panels,
  customLabels = {},
  onAddTab = null,
}: {
  sheetId: string;
  journalHref: string | null;
  /** Lo que quien mira tiene: lo que no está, no se ofrece. */
  panels: Partial<Record<SheetTabKey, ReactNode>>;
  /** Los nombres de las pestañas propias, por clave. */
  customLabels?: Partial<Record<SheetTabKey, string>>;
  /** Crea una pestaña propia; nulo si quien mira no puede. */
  onAddTab?: ((name: string) => void) | null;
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
  return (
    <div className="flex flex-col gap-2">
      <nav
        aria-label={es.sheets.tabs.access}
        className="flex flex-nowrap items-center gap-1 overflow-x-auto pb-1"
      >
        {available.map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => save(openTab(state, tab))}
            aria-pressed={(state.panes as SheetTabKey[]).includes(tab)}
            className="text-wiki-muted hover:bg-wiki-hover hover:text-wiki-text aria-pressed:border-wiki-accent aria-pressed:text-wiki-text rounded-t-wiki border-b-2 border-transparent px-3 py-2 text-sm font-semibold whitespace-nowrap"
          >
            {nameOf(tab)}
          </button>
        ))}
        {onAddTab &&
          (adding ? (
            <form
              className="flex items-center gap-1"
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
              className="text-wiki-link px-2 text-sm whitespace-nowrap hover:underline"
            >
              + {es.sheets.customTabs.add}
            </button>
          ))}
        {journalHref && (
          <Link
            href={journalHref}
            className="text-wiki-link flex items-center gap-1 px-2 text-sm hover:underline"
          >
            <BookOpenTextIcon size={14} aria-hidden /> {es.sheets.tabs.journal}
          </Link>
        )}
        {second ? (
          <button
            type="button"
            onClick={() => save(unsplit(state))}
            className="text-wiki-link ml-auto hidden text-sm hover:underline pane-md:block"
          >
            {es.sheets.tabs.unsplit}
          </button>
        ) : null}
      </nav>

      <div
        role="tablist"
        aria-label={es.sheets.tabs.open}
        className="border-wiki-border flex flex-wrap gap-1 border-b"
      >
        {state.open.map((tab) => (
          <span key={tab} className="flex items-center">
            <button
              type="button"
              role="tab"
              aria-selected={(state.panes as SheetTabKey[]).includes(tab)}
              onClick={() => save(openTab(state, tab))}
              className="aria-selected:text-wiki-accent aria-selected:border-wiki-accent text-wiki-muted border-b-2 border-transparent px-2 py-1 text-sm"
            >
              {nameOf(tab)}
            </button>
            {tab !== first && !second && (
              <button
                type="button"
                aria-label={es.sheets.tabs.split(nameOf(tab))}
                title={es.sheets.tabs.split(nameOf(tab))}
                onClick={() => save(splitTab(state, tab))}
                className="text-wiki-muted hover:text-wiki-text hidden p-1 pane-md:block"
              >
                <ColumnsIcon size={12} aria-hidden />
              </button>
            )}
            {state.open.length > 1 && (
              <button
                type="button"
                aria-label={es.sheets.tabs.close(nameOf(tab))}
                onClick={() => save(closeTab(state, tab))}
                className="text-wiki-muted hover:text-wiki-text p-1"
              >
                <XIcon size={12} aria-hidden />
              </button>
            )}
          </span>
        ))}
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
