"use client";

import { CaretDownIcon } from "@/components/icons/caret-down";
import type { ReactNode } from "react";
import { es } from "@/i18n/es";

// Una tarjeta con título que la pliega. El título es un botón: se puede con teclado y lector de
// pantalla. Plegada, solo queda el título (y el resumen, si lo hay). Como en el diseño aprobado:
// ícono, título en mayúsculas y la flecha a la derecha.

export function FoldCard({
  title,
  icon,
  summary,
  folded,
  onToggle,
  actions,
  children,
  className = "",
  label,
}: {
  title: ReactNode;
  icon?: ReactNode;
  /** Lo que se ve aun plegada (por ejemplo, un número). */
  summary?: ReactNode;
  folded: boolean;
  onToggle: () => void;
  /** Botones a la derecha del título. */
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  /** Nombre de la región para lectores de pantalla y pruebas; por defecto, el título si es texto. */
  label?: string;
}) {
  return (
    <section
      aria-label={label ?? (typeof title === "string" ? title : undefined)}
      className={`bg-wiki-canvas wiki-shadow rounded-[var(--wiki-radius-panel)] ${className}`}
    >
      <header className="flex items-center gap-1 pr-2">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={!folded}
          title={folded ? es.sheets.layout.unfold : es.sheets.layout.fold}
          className="hover:bg-wiki-hover flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-[var(--wiki-radius-panel)] py-2.5 pr-1 pl-3.5 text-left"
        >
          {icon && <span className="text-wiki-muted flex shrink-0">{icon}</span>}
          <span className="text-wiki-text truncate text-[11.5px] font-bold tracking-[.09em] uppercase opacity-85">
            {title}
          </span>
          <span className="ml-auto flex shrink-0 items-center gap-2">
            {folded && summary && <span className="text-sm tabular-nums">{summary}</span>}
            <CaretDownIcon
              size={16}
              aria-hidden
              className={`text-wiki-muted transition-transform ${folded ? "-rotate-90" : ""}`}
            />
          </span>
        </button>
        {actions}
      </header>
      {!folded && <div className="flex flex-col gap-3 px-3.5 pt-0.5 pb-3">{children}</div>}
    </section>
  );
}
