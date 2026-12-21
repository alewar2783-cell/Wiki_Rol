"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { CheckIcon } from "@/components/icons/check";
import { es } from "@/i18n/es";
import { colorSchemeOf, themeStyleVars } from "@/lib/theme/css";
import { presetToTheme, THEME_PRESETS, type ThemePreset } from "@/lib/theme/presets";
import type { Theme } from "@/lib/theme/schema";
import { saveTheme } from "@/server/actions/theme";

const t = es.theme.gallery;

/** ¿El tema del mundo es este estilo? (mismos colores, letras y forma: la imagen es del mundo y no cuenta) */
export function isPreset(theme: Theme, preset: ThemePreset): boolean {
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  return (
    same(theme.colors, preset.theme.colors) &&
    same(theme.fonts, preset.theme.fonts) &&
    same(theme.shape, preset.theme.shape)
  );
}

/** El estilo con la imagen (y su encuadre) que ya tiene el mundo: así la vista previa es el mundo, no un ejemplo. */
export function presetForWorld(preset: ThemePreset, base: Theme): Theme {
  return { ...presetToTheme(preset), background: { ...base.background } };
}

/**
 * Una miniatura del mundo con el tema aplicado solo a ella (data-theme-scope): la escena con la imagen del mundo, una
 * tarjeta de vidrio con el nombre, un texto, un enlace y el botón principal. Son los mismos tokens que la app.
 */
export function WorldThumb({
  theme,
  worldSlug,
  worldName,
}: {
  theme: Theme;
  worldSlug: string;
  worldName: string;
}) {
  return (
    <span
      data-theme-scope
      aria-hidden
      className="relative block aspect-[4/3] overflow-hidden"
      style={{
        ...themeStyleVars(theme, worldSlug),
        colorScheme: colorSchemeOf(theme.colors),
        backgroundColor: "var(--wiki-bg)",
        color: "var(--wiki-text)",
        fontFamily: "var(--wiki-font-body)",
      }}
    >
      <span
        className="absolute inset-0 scale-110 bg-cover bg-center"
        style={{ backgroundImage: "var(--wiki-bg-image)", filter: "blur(2px)" }}
      />
      <span
        className="absolute inset-0"
        style={{
          background: "color-mix(in srgb, var(--wiki-bg) 45%, transparent)",
        }}
      />
      <span className="bg-wiki-glass border-wiki-glass-line rounded-wiki absolute bottom-[9%] left-[8%] w-[66%] flex flex-col gap-1 overflow-hidden border p-2.5 text-left [&>*]:shrink-0">
        <span className="font-display text-wiki-title truncate text-[15px] leading-tight font-bold">
          {worldName}
        </span>
        <span className="bg-wiki-text/60 block h-1 w-4/5 rounded-full" />
        <span className="bg-wiki-text/35 block h-1 w-3/5 rounded-full" />
        <span className="text-wiki-link truncate text-[10.5px] underline">{t.sampleLink}</span>
        <span className="mt-1 flex items-center gap-1">
          <span className="bg-wiki-accent block h-3.5 w-10 rounded-[var(--wiki-radius)]" />
          <span className="bg-wiki-gm block size-2 rounded-full" />
        </span>
      </span>
    </span>
  );
}

/**
 * La galería del GM (mockup aprobado: 5 columnas): cada estilo listo se ve como el mundo con ese tema. Elegir uno lo
 * aplica al mundo al instante (con su imagen); para retocar colores o letras está «Editar».
 */
export function ThemeGallery({
  base,
  worldSlug,
  worldName,
}: {
  base: Theme;
  worldSlug: string;
  worldName: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const current = THEME_PRESETS.find((preset) => isPreset(base, preset))?.id ?? null;

  const choose = (preset: ThemePreset) =>
    start(async () => {
      setError(null);
      const outcome = await saveTheme({
        worldSlug,
        campaignId: null,
        theme: presetForWorld(preset, base),
        preset: preset.id,
      });
      if (!outcome.ok) setError(outcome.error);
      else router.refresh();
    });

  return (
    <div className="flex flex-col gap-3" aria-busy={pending || undefined}>
      <ul aria-label={t.label} className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {THEME_PRESETS.map((preset) => {
          const on = preset.id === current;
          return (
            <li key={preset.id}>
              <button
                type="button"
                aria-pressed={on}
                aria-label={es.theme.presets.apply(preset.name)}
                disabled={pending}
                onClick={() => !on && choose(preset)}
                className="border-wiki-line hover:border-wiki-glass-line-strong aria-pressed:border-wiki-accent rounded-wiki block w-full overflow-hidden border text-left aria-pressed:ring-1 aria-pressed:ring-[var(--wiki-accent)] disabled:opacity-70"
              >
                <WorldThumb
                  theme={presetForWorld(preset, base)}
                  worldSlug={worldSlug}
                  worldName={worldName}
                />
                <span className="flex items-center gap-1.5 px-2.5 py-2 text-[13.5px] font-semibold">
                  <span className="min-w-0 truncate">{preset.name}</span>
                  {on && <CheckIcon size={14} className="text-wiki-accent ml-auto shrink-0" />}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {current === null && <p className="text-wiki-muted text-[13px]">{t.custom}</p>}
      {error && (
        <p role="alert" className="text-wiki-danger text-sm">
          {error}
        </p>
      )}
    </div>
  );
}
