"use client";

import { useEffect, useSyncExternalStore } from "react";
import { es } from "@/i18n/es";
import { applyPrefs, FONT_SIZES, type Prefs, PREFS_KEY, readPrefs, UI_SIZES } from "@/lib/prefs";

const CHANGED = "wiki:prefs";
const subscribe = (onChange: () => void) => {
  window.addEventListener(CHANGED, onChange);
  return () => window.removeEventListener(CHANGED, onChange);
};
const read = () => {
  try {
    return localStorage.getItem(PREFS_KEY) ?? "";
  } catch {
    return "";
  }
};

function usePrefs(): [Prefs, (next: Prefs) => void] {
  const raw = useSyncExternalStore(subscribe, read, () => "");
  const prefs = readPrefs(raw || null);
  const set = (next: Prefs) => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(next));
    } catch {
      // sin almacenamiento: queda solo en esta pestaña
    }
    applyPrefs(next, document.documentElement);
    window.dispatchEvent(new Event(CHANGED));
  };
  return [prefs, set];
}

/** Aplica al abrir lo que esta persona eligió. No dibuja nada. */
export function AppearanceApplier() {
  const [prefs] = usePrefs();
  useEffect(() => applyPrefs(prefs, document.documentElement), [prefs]);
  return null;
}

/** Los dos tamaños, como botones: elegir uno lo aplica y lo recuerda en este navegador. */
export function AppearanceControls() {
  const [prefs, set] = usePrefs();
  const row = (
    label: string,
    sizes: readonly number[],
    current: number,
    pick: (value: number) => void,
  ) => (
    <div role="group" aria-label={label} className="flex flex-col gap-1">
      <span className="text-wiki-muted text-[12.5px] font-semibold">{label}</span>
      <div className="flex gap-1">
        {sizes.map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={value === current}
            onClick={() => pick(value)}
            className="bg-wiki-bg text-wiki-text/80 border-wiki-border aria-pressed:border-wiki-accent aria-pressed:text-wiki-text rounded-wiki min-h-11 flex-1 border text-sm aria-pressed:font-bold md:min-h-9"
          >
            {value}%
          </button>
        ))}
      </div>
    </div>
  );
  return (
    <div className="flex flex-col gap-2.5 px-2.5 py-2">
      {row(es.profile.fontSize, FONT_SIZES, prefs.font, (font) => set({ ...prefs, font }))}
      {row(es.profile.uiSize, UI_SIZES, prefs.ui, (ui) => set({ ...prefs, ui }))}
    </div>
  );
}
