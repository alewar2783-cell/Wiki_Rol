"use client";

import { es } from "@/i18n/es";
import type { ThemeShape } from "@/lib/theme/schema";
import { InheritMark, type Inheritance } from "./inherit-mark";

// La forma de los paneles: redondeo de las esquinas, grosor del borde y sombra.
export function ShapeControls({
  shape,
  onChange,
  inheritance,
}: {
  shape: ThemeShape;
  onChange: (field: keyof ThemeShape, value: number | string) => void;
  inheritance: Inheritance;
}) {
  const t = es.theme.shape;
  return (
    <div className="flex flex-col gap-2 text-sm">
      <label className="flex flex-wrap items-center gap-2">
        <span className="min-w-40">{t.radius}</span>
        <input
          type="range"
          min={0}
          max={24}
          step={1}
          value={shape.radius}
          aria-label={t.radius}
          onChange={(event) => onChange("radius", Number(event.target.value))}
        />
        <span className="w-10 tabular-nums">{shape.radius} px</span>
        <InheritMark inheritance={inheritance} group="shape" field="radius" />
      </label>
      <label className="flex flex-wrap items-center gap-2">
        <span className="min-w-40">{t.borderWidth}</span>
        <input
          type="range"
          min={0}
          max={4}
          step={1}
          value={shape.borderWidth}
          aria-label={t.borderWidth}
          onChange={(event) => onChange("borderWidth", Number(event.target.value))}
        />
        <span className="w-10 tabular-nums">{shape.borderWidth} px</span>
        <InheritMark inheritance={inheritance} group="shape" field="borderWidth" />
      </label>
      <label className="flex flex-wrap items-center gap-2">
        <span className="min-w-40">{t.shadow}</span>
        <select
          value={shape.shadow}
          aria-label={t.shadow}
          onChange={(event) => onChange("shadow", event.target.value)}
          className="border-wiki-border bg-wiki-bg rounded-wiki border px-1.5 py-0.5"
        >
          {(["none", "soft", "strong"] as const).map((value) => (
            <option key={value} value={value}>
              {t.shadows[value]}
            </option>
          ))}
        </select>
        <InheritMark inheritance={inheritance} group="shape" field="shadow" />
      </label>
    </div>
  );
}
