"use client";

import { Palette } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { es } from "@/i18n/es";
import { setUseWorldThemes } from "@/server/actions/theme";

// El interruptor personal de la barra superior: usar el tema del mundo o el aspecto estándar. Se guarda en el perfil, así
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
      title={label}
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const outcome = await setUseWorldThemes({ enabled: !enabled });
          if (outcome.ok) router.refresh();
        })
      }
      className={`rounded-wiki hover:text-wiki-text p-2 disabled:opacity-50 ${
        enabled ? "text-wiki-accent" : "text-wiki-muted"
      }`}
    >
      <Palette size={20} aria-hidden />
    </button>
  );
}
