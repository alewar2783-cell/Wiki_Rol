"use client";

import { useState } from "react";
import { es } from "@/i18n/es";
import { type ColorKey, HEX_COLOR, type ThemeColors } from "@/lib/theme/schema";
import { InheritMark, type Inheritance } from "./inherit-mark";

// Los 14 colores del tema, agrupados como en la spec. Cada uno: selector de color + el código `#rrggbb` escrito.

const GROUPS: { title: string; keys: ColorKey[] }[] = [
  { title: es.theme.groups.canvas, keys: ["bg", "canvas"] },
  {
    title: es.theme.groups.panels,
    keys: ["panel_bg", "panel_border", "panel_header_bg", "panel_header_fg"],
  },
  { title: es.theme.groups.text, keys: ["text", "text_muted", "link", "link_missing"] },
  { title: es.theme.groups.accent, keys: ["accent", "success", "warning", "danger"] },
];

function ColorRow({
  colorKey,
  value,
  onChange,
  inheritance,
}: {
  colorKey: ColorKey;
  value: string;
  onChange: (value: string) => void;
  inheritance: Inheritance;
}) {
  const label = es.theme.colors[colorKey];
  const [typed, setTyped] = useState(value);
  // Si el color cambia desde afuera (el selector, un estilo, «volver a heredar»), el texto lo sigue
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setTyped(value);
  }
  return (
    <li className="flex flex-wrap items-center gap-2 text-sm">
      <input
        type="color"
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-7 w-9 cursor-pointer rounded border-0 bg-transparent p-0"
      />
      <span className="min-w-40 flex-1">{label}</span>
      <input
        type="text"
        aria-label={`${label} (código)`}
        value={typed}
        maxLength={7}
        spellCheck={false}
        onChange={(event) => {
          setTyped(event.target.value);
          if (HEX_COLOR.test(event.target.value)) onChange(event.target.value.toLowerCase());
        }}
        onBlur={() => setTyped(value)}
        className="border-wiki-border bg-wiki-bg rounded-wiki w-24 border px-1.5 py-0.5 font-mono text-xs"
      />
      <InheritMark inheritance={inheritance} group="colors" field={colorKey} />
    </li>
  );
}

export function ColorControls({
  colors,
  onChange,
  inheritance,
}: {
  colors: ThemeColors;
  onChange: (key: ColorKey, value: string) => void;
  inheritance: Inheritance;
}) {
  return (
    <div className="flex flex-col gap-3">
      {GROUPS.map((group) => (
        <fieldset key={group.title} className="flex flex-col gap-1">
          <legend className="text-wiki-muted mb-1 text-xs font-semibold tracking-wide uppercase">
            {group.title}
          </legend>
          <ul className="flex flex-col gap-1.5">
            {group.keys.map((key) => (
              <ColorRow
                key={key}
                colorKey={key}
                value={colors[key]}
                onChange={(value) => onChange(key, value)}
                inheritance={inheritance}
              />
            ))}
          </ul>
        </fieldset>
      ))}
    </div>
  );
}
