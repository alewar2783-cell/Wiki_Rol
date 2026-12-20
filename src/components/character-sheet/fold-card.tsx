"use client";

import { CaretDownIcon } from "@/components/icons/caret-down";
import type { ReactNode } from "react";
import { es } from "@/i18n/es";

// Una tarjeta con título que la pliega. El título es un botón: se puede con teclado y lector de
// pantalla. Plegada, solo queda el título (y el resumen, si lo hay).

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
      className={`bg-wiki-canvas rounded-wiki shadow-sm ${className}`}
    >
      <header className="flex items-center gap-1 pr-2">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={!folded}
          title={folded ? es.sheets.layout.unfold : es.sheets.layout.fold}
          className="hover:bg-wiki-hover rounded-wiki flex min-w-0 flex-1 items-center gap-2 px-3.5 py-2.5 text-left"
        >
          <CaretDownIcon
            size={14}
            aria-hidden
            className={`text-wiki-muted shrink-0 transition-transform ${folded ? "-rotate-90" : ""}`}
          />
          {icon && <span className="text-wiki-accent shrink-0">{icon}</span>}
          <span className="text-wiki-muted truncate text-xs font-semibold tracking-wide uppercase">
            {title}
          </span>
          {folded && summary && <span className="ml-auto text-sm tabular-nums">{summary}</span>}
        </button>
        {actions}
      </header>
      {!folded && <div className="flex flex-col gap-2 px-3 pt-1 pb-3">{children}</div>}
    </section>
  );
}
