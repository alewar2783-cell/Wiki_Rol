"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { PaintBrushIcon } from "@/components/icons/paint-brush";
import { PaletteIcon } from "@/components/icons/palette";
import { es } from "@/i18n/es";
import { THEME_PRESETS } from "@/lib/theme/presets";
import { setPersonalTheme, setUseWorldThemes } from "@/server/actions/theme";

const t = es.theme.personal;

const row = "flex min-h-12 items-center gap-3 px-2.5 py-1.5";

/**
 * Apariencia de la cuenta (mockup aprobado): «Usar el tema de cada mundo» y, apagado, «Tu tema». Se guardan en el perfil
 * (valen en todos los dispositivos); al cambiar se vuelve a pedir la página para verlo al instante.
 */
export function ThemePrefs({
  useWorldThemes,
  personalTheme,
}: {
  useWorldThemes: boolean;
  personalTheme: string | null;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  // Siguen al control al instante; el servidor confirma después
  const [on, setOn] = useState(useWorldThemes);
  const [mine, setMine] = useState(personalTheme ?? "");
  const selectId = useId();

  const toggle = () => {
    const next = !on;
    setOn(next);
    start(async () => {
      const outcome = await setUseWorldThemes({ enabled: next });
      if (outcome.ok) router.refresh();
      else setOn(!next);
    });
  };

  const choose = (value: string) => {
    setMine(value);
    start(async () => {
      const outcome = await setPersonalTheme({ preset: value || null });
      if (outcome.ok) router.refresh();
    });
  };

  return (
    <div className="flex flex-col" aria-busy={pending || undefined}>
      <div className={row}>
        <PaletteIcon size={18} className="text-wiki-muted shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] font-semibold">{t.useWorld}</span>
          <span className="text-wiki-muted block text-[12.5px]">
            {on ? t.useWorldHintOn : t.useWorldHint}
          </span>
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label={t.useWorld}
          onClick={toggle}
          className="bg-wiki-control aria-checked:bg-wiki-accent relative h-6 w-10 shrink-0 rounded-full transition-colors after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-white after:transition-transform aria-checked:after:translate-x-4"
        />
      </div>
      {!on && (
        <div className={row}>
          <PaintBrushIcon size={18} className="text-wiki-muted shrink-0" />
          <label htmlFor={selectId} className="min-w-0 flex-1 text-[14px] font-semibold">
            {t.mine}
          </label>
          <select
            id={selectId}
            value={mine}
            onChange={(event) => choose(event.target.value)}
            className="border-wiki-border bg-wiki-bg text-wiki-text rounded-wiki min-h-9 w-36 border px-2 text-sm"
          >
            <option value="">{t.standard}</option>
            {THEME_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.name}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}
