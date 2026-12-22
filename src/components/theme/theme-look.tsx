"use client";

import { type ReactNode, useState } from "react";
import { useGroupView } from "@/components/panels/settings-popup";
import { es } from "@/i18n/es";

const t = es.theme.gallery;

// Aspecto en Ajustes (mockup aprobado): «Tema del mundo» con Elegir (la galería) o Editar (el editor completo, con las
// campañas). Las dos partes llegan armadas desde el servidor; acá solo se muestra una. «Cambiar imagen» abre Editar.
export function ThemeLook({ gallery, editor }: { gallery: ReactNode; editor: ReactNode }) {
  const view = useGroupView();
  const [mode, setMode] = useState<"choose" | "edit">("choose");
  const [seen, setSeen] = useState(view?.seq ?? 0);
  // Un pedido nuevo de abrir Editar (desde General) cambia la vista mientras se dibuja, sin efecto aparte
  if (view && view.seq !== seen) {
    setSeen(view.seq);
    if (view.name === "editar") setMode("edit");
  }
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="text-[18px] leading-tight font-bold">{t.title}</h3>
        <div
          role="group"
          aria-label={t.mode}
          className="border-wiki-line ml-auto flex rounded-[var(--wiki-radius)] border p-0.5"
        >
          {(["choose", "edit"] as const).map((one) => (
            <button
              key={one}
              type="button"
              aria-pressed={mode === one}
              onClick={() => setMode(one)}
              className="text-wiki-soft aria-pressed:bg-wiki-selected aria-pressed:text-wiki-text min-h-9 rounded-[calc(var(--wiki-radius)-2px)] px-3 text-[13.5px] font-semibold md:min-h-8"
            >
              {one === "choose" ? t.choose : t.edit}
            </button>
          ))}
        </div>
      </div>
      <p className="text-wiki-muted -mt-1 text-[12.5px]">{t.intro}</p>
      <div hidden={mode !== "choose"}>{gallery}</div>
      <div hidden={mode !== "edit"}>{editor}</div>
    </div>
  );
}
