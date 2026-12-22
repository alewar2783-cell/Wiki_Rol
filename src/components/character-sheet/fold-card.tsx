"use client";

import { CaretDownIcon } from "@/components/icons/caret-down";
import type { ReactNode } from "react";
import { es } from "@/i18n/es";
import { sheetCard } from "./look";

// Una tarjeta con título que la pliega. El título es un botón: se puede con teclado y lector de
// pantalla. Plegada, solo queda el título (y el resumen, si lo hay). Como en el diseño aprobado:
// ícono, título, un contador y la flecha a la derecha.

export function FoldCard({
  title,
  icon,
  count,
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
  /** Un dato chico al lado del título («18 equipados»). */
  count?: ReactNode;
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
      className={`${sheetCard} min-w-0 ${className}`}
    >
      <header className="flex items-center">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={!folded}
          title={folded ? es.sheets.layout.unfold : es.sheets.layout.fold}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-[var(--wiki-radius-panel)] py-2 pr-2 pl-3.5 text-left"
        >
          {icon && <span className="text-wiki-muted flex shrink-0">{icon}</span>}
          <span className="text-wiki-text truncate text-[13.5px] font-bold">{title}</span>
          {count !== undefined && (
            <span className="text-wiki-muted shrink-0 text-xs font-semibold tabular-nums">
              {count}
            </span>
          )}
          <span className="ml-auto flex shrink-0 items-center gap-2">
            {folded && summary && <span className="text-sm tabular-nums">{summary}</span>}
            <CaretDownIcon
              size={16}
              aria-hidden
              className={`text-wiki-muted transition-transform motion-reduce:transition-none ${folded ? "-rotate-90" : ""}`}
            />
          </span>
        </button>
        {actions && (
          <span className="flex shrink-0 items-center gap-2 pr-3 empty:hidden pointer-coarse:py-1.5">
            {actions}
          </span>
        )}
      </header>
      {!folded && <div className="flex flex-col gap-3 px-3.5 pt-0.5 pb-3">{children}</div>}
    </section>
  );
}
