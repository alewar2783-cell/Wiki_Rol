"use client";

import { PaletteIcon } from "@/components/icons/palette";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { es } from "@/i18n/es";
import { setUseWorldThemes } from "@/server/actions/theme";

// El interruptor personal del menú del mundo: usar el tema del mundo o el aspecto estándar. Se guarda en el perfil, así
// que vale en todos los dispositivos; al cambiar se vuelve a pedir la página para que se vea al instante.
export function ThemeToggle({ enabled }: { enabled: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const label = enabled ? es.theme.toggle.on : es.theme.toggle.off;
  return (
    <button
      type="button"
      aria-pressed={enabled}
      aria-label={label}
      title={`${label}. ${es.theme.toggle.hint}`}
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const outcome = await setUseWorldThemes({ enabled: !enabled });
          if (outcome.ok) router.refresh();
        })
      }
      className="bg-wiki-hover hover:bg-wiki-selected rounded-wiki flex min-h-11 w-full items-center gap-2 px-2.5 text-left disabled:opacity-50 md:min-h-9"
    >
      <PaletteIcon
        size={18}
        aria-hidden
        className={`shrink-0 ${enabled ? "text-wiki-accent" : "text-wiki-muted"}`}
      />
      <span aria-hidden>{enabled ? es.theme.toggle.short.on : es.theme.toggle.short.off}</span>
    </button>
  );
}
