"use client";

import { es } from "@/i18n/es";
import { DEFAULT_FILTERS, type Filters } from "@/lib/image-edit/schema";
import type { PaletteColor } from "./palette";
import { useThemePalette } from "./use-theme-palette";
import type { EditorState } from "./use-editor-state";

const f = es.imageEditor.filters;
/** Intensidad con la que arranca un tinte recién elegido. */
const DEFAULT_TINT_AMOUNT = 0.3;

export type FilterPanelViewProps = {
  filters: Filters;
  /** Colores ofrecidos para el tinte (la misma paleta del dibujo). */
  tintColors: PaletteColor[];
  onChange: (filters: Filters) => void;
  onReset: () => void;
};

type SliderProps = {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  disabled?: boolean;
  /** Texto del valor a la derecha (por defecto, el número). */
  display?: string;
  onChange: (value: number) => void;
};

function FilterSlider({ label, min, max, step, value, disabled, display, onChange }: SliderProps) {
  return (
    <label className="text-wiki-text grid grid-cols-[6rem_1fr_3.5rem] items-center gap-2 text-sm">
      <span>{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
        className="accent-[var(--wiki-accent)] disabled:opacity-40"
      />
      <output className="text-wiki-muted text-right tabular-nums">
        {display ?? String(value)}
      </output>
    </label>
  );
}

function FilterSwitch({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <label className="text-wiki-text flex cursor-pointer items-center gap-2 text-sm">
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        aria-checked={checked}
        aria-label={label}
        onChange={(e) => onChange(e.target.checked)}
        className="accent-[var(--wiki-accent)]"
      />
      <span>{label}</span>
    </label>
  );
}

// Panel de filtros. Pura: recibe los filtros y avisa de cada cambio con el objeto `Filters` completo.
export function FilterPanelView({ filters, tintColors, onChange, onReset }: FilterPanelViewProps) {
  const set = (patch: Partial<Filters>) => onChange({ ...filters, ...patch });
  // Pixelado y posterizado: 0 = apagado y el esquema no admite 1, así que 1 se lee como apagado.
  const steps = (v: number) => (v < 2 ? 0 : v);
  return (
    <section
      aria-label={f.title}
      className="bg-wiki-panel border-wiki-border rounded-wiki flex flex-col gap-2 border p-3"
    >
      <h2 className="text-wiki-text text-sm font-semibold">{f.title}</h2>

      <FilterSlider
        label={f.brightness}
        min={-1}
        max={1}
        step={0.05}
        value={filters.brightness}
        onChange={(v) => set({ brightness: v })}
      />
      <FilterSlider
        label={f.contrast}
        min={-100}
        max={100}
        step={1}
        value={filters.contrast}
        onChange={(v) => set({ contrast: v })}
      />
      <FilterSlider
        label={f.saturation}
        min={-1}
        max={1}
        step={0.05}
        value={filters.saturation}
        onChange={(v) => set({ saturation: v })}
      />
      <FilterSlider
        label={f.hue}
        min={-180}
        max={180}
        step={1}
        value={filters.hue}
        onChange={(v) => set({ hue: v })}
      />

      <div className="flex flex-wrap gap-4">
        <FilterSwitch
          label={f.sepia}
          checked={filters.sepia}
          onChange={(on) => set({ sepia: on })}
        />
        <FilterSwitch
          label={f.grayscale}
          checked={filters.grayscale}
          onChange={(on) => set({ grayscale: on })}
        />
      </div>

      <FilterSlider
        label={f.pixelate}
        min={0}
        max={40}
        step={1}
        value={filters.pixelate}
        display={filters.pixelate === 0 ? f.off : String(filters.pixelate)}
        onChange={(v) => set({ pixelate: steps(v) })}
      />
      <FilterSlider
        label={f.posterize}
        min={0}
        max={32}
        step={1}
        value={filters.posterize}
        display={filters.posterize === 0 ? f.off : String(filters.posterize)}
        onChange={(v) => set({ posterize: steps(v) })}
      />

      <div role="group" aria-label={f.tintColor} className="flex flex-wrap items-center gap-1">
        <span className="text-wiki-text mr-1 w-24 text-sm">{f.tint}</span>
        <button
          type="button"
          aria-pressed={filters.tint === null}
          onClick={() => set({ tint: null })}
          className="border-wiki-border text-wiki-text rounded-wiki border px-2 py-0.5 text-xs aria-pressed:bg-wiki-accent aria-pressed:text-wiki-bg"
        >
          {f.noTint}
        </button>
        {tintColors.map((c) => {
          const active = filters.tint?.color === c.value;
          return (
            <button
              key={c.value}
              type="button"
              data-tint={c.value}
              aria-label={c.label}
              aria-pressed={active}
              title={c.label}
              onClick={() =>
                set({
                  tint: { color: c.value, amount: filters.tint?.amount ?? DEFAULT_TINT_AMOUNT },
                })
              }
              style={{ backgroundColor: c.value }}
              className={`border-wiki-border size-5 rounded-full border ${active ? "ring-wiki-accent ring-2 ring-offset-1" : ""}`}
            />
          );
        })}
      </div>
      <FilterSlider
        label={f.tintAmount}
        min={0}
        max={1}
        step={0.05}
        value={filters.tint?.amount ?? 0}
        disabled={filters.tint === null}
        onChange={(v) => filters.tint && set({ tint: { color: filters.tint.color, amount: v } })}
      />

      <button
        type="button"
        onClick={onReset}
        className="border-wiki-border text-wiki-text rounded-wiki hover:bg-wiki-header mt-1 self-start border px-3 py-1 text-sm"
      >
        {f.reset}
      </button>
    </section>
  );
}

/** Panel conectado al estado del editor. «Restablecer» apaga todos los filtros (un paso de historial). */
export function FilterPanel({ state }: { state: EditorState }) {
  const tintColors = useThemePalette();
  return (
    <FilterPanelView
      filters={state.doc.filters}
      tintColors={tintColors}
      onChange={state.setFilters}
      onReset={() => state.setFilters(DEFAULT_FILTERS)}
    />
  );
}
