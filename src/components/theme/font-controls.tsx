"use client";

import { es } from "@/i18n/es";
import { APP_FONTS, fontVar, isAppFont, THEME_FONTS } from "@/lib/theme/fonts";
import type { ThemeFonts } from "@/lib/theme/schema";
import { InheritMark, type Inheritance } from "./inherit-mark";

// Las tipografías de títulos y de cuerpo, de la lista curada, agrupadas por estilo, con una muestra de cómo se lee.

const CATEGORIES = Object.keys(
  es.theme.fonts.categories,
) as (keyof typeof es.theme.fonts.categories)[];

function FontSelect({
  field,
  value,
  onChange,
  inheritance,
}: {
  field: "display" | "body";
  value: string;
  onChange: (value: string) => void;
  inheritance: Inheritance;
}) {
  const label = es.theme.fonts[field];
  return (
    <div className="flex flex-col gap-1 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={`theme-font-${field}`} className="min-w-40">
          {label}
        </label>
        <select
          id={`theme-font-${field}`}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="border-wiki-border bg-wiki-bg rounded-wiki border px-1.5 py-0.5"
        >
          {CATEGORIES.map((category) => (
            <optgroup key={category} label={es.theme.fonts.categories[category]}>
              {THEME_FONTS.filter(
                (font) =>
                  font.category === category &&
                  (!isAppFont(font.id) || font.id === APP_FONTS[field]),
              ).map((font) => (
                <option key={font.id} value={font.id}>
                  {font.label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <InheritMark inheritance={inheritance} group="fonts" field={field} />
      </div>
      <p className="text-wiki-muted text-base" style={{ fontFamily: fontVar(value) }}>
        {es.theme.fonts.sample}
      </p>
    </div>
  );
}

export function FontControls({
  fonts,
  onChange,
  inheritance,
}: {
  fonts: ThemeFonts;
  onChange: (field: "display" | "body", value: string) => void;
  inheritance: Inheritance;
}) {
  return (
    <div className="flex flex-col gap-3">
      <FontSelect
        field="display"
        value={fonts.display}
        onChange={(value) => onChange("display", value)}
        inheritance={inheritance}
      />
      <FontSelect
        field="body"
        value={fonts.body}
        onChange={(value) => onChange("body", value)}
        inheritance={inheritance}
      />
    </div>
  );
}
