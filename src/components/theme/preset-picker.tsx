"use client";

import { es } from "@/i18n/es";
import { presetToTheme, THEME_PRESETS, type ThemePreset } from "@/lib/theme/presets";

// Los diez estilos listos: cada botón muestra la paleta del estilo. Aplicar uno reemplaza todo lo de esa pestaña.
export function PresetPicker({ onApply }: { onApply: (preset: ThemePreset) => void }) {
  return (
    <ul className="grid grid-cols-2 gap-2 pane-sm:grid-cols-3">
      {THEME_PRESETS.map((preset) => {
        const { colors } = presetToTheme(preset);
        return (
          <li key={preset.id}>
            <button
              type="button"
              aria-label={es.theme.presets.apply(preset.name)}
              onClick={() => onApply(preset)}
              className="border-wiki-border hover:bg-wiki-hover rounded-wiki flex w-full flex-col gap-1 border p-2 text-left text-sm"
            >
              <span className="font-semibold">{preset.name}</span>
              <span aria-hidden className="flex h-3 overflow-hidden rounded-full">
                {[
                  colors.bg,
                  colors.panel_bg,
                  colors.panel_header_bg,
                  colors.accent,
                  colors.link,
                ].map((color) => (
                  <span key={color} className="flex-1" style={{ background: color }} />
                ))}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
