"use client";

import { CaretDownIcon } from "@/components/icons/caret-down";
import type { ReactNode } from "react";
import { es } from "@/i18n/es";
import { useSheetLayout } from "./use-sheet-layout";

// Una sección de una pestaña de la ficha: título grande con su flecha para plegarla, un contador y
// botones a la derecha. Lo plegado se recuerda por ficha, en este dispositivo.

export function FoldSection({
  sheetId,
  foldKey,
  title,
  icon,
  count,
  actions,
  children,
  className = "",
}: {
  sheetId: string;
  /** Con qué nombre se recuerda si está plegada. */
  foldKey: string;
  title: string;
  icon?: ReactNode;
  count?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const layout = useSheetLayout(sheetId);
  const key = `section:${foldKey}`;
  const folded = layout.folded(key);
  return (
    <section aria-label={title} className={`flex flex-col ${className}`}>
      <h2
        className={`font-display flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[22px] leading-tight font-bold ${folded ? "text-wiki-muted" : "text-wiki-title mb-3"}`}
      >
        <button
          type="button"
          onClick={() => layout.toggleFold(key)}
          aria-expanded={!folded}
          title={folded ? es.sheets.layout.unfold : es.sheets.layout.fold}
          className="text-wiki-muted hover:bg-wiki-hover hover:text-wiki-text rounded-wiki -ml-1.5 grid size-[26px] shrink-0 place-items-center"
        >
          <CaretDownIcon
            size={16}
            aria-hidden
            className={`transition-transform ${folded ? "-rotate-90" : ""}`}
          />
        </button>
        {icon && <span className="text-wiki-muted flex shrink-0">{icon}</span>}
        <span className="min-w-0">{title}</span>
        {count !== undefined && (
          <span className="text-wiki-muted font-sans text-[13.5px] font-semibold">{count}</span>
        )}
        {actions && (
          <span className="ml-auto flex items-center gap-1.5 font-sans text-sm font-normal">
            {actions}
          </span>
        )}
      </h2>
      {!folded && children}
    </section>
  );
}

/** Un control segmentado chico (Con imagen / Compacta, Tarjetas / Lista…). */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  small = false,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; icon?: ReactNode }[];
  onChange: (value: T) => void;
  small?: boolean;
}) {
  return (
    <span
      role="group"
      aria-label={label}
      className="bg-wiki-panel rounded-wiki inline-flex shrink-0 gap-0.5 p-[3px]"
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={`text-wiki-muted aria-pressed:bg-wiki-selected aria-pressed:text-wiki-text rounded-wiki flex items-center gap-1.5 font-semibold whitespace-nowrap ${
            small ? "h-6 px-2 text-xs" : "h-7 px-2.5 text-[13.5px]"
          }`}
        >
          {option.icon}
          {option.label}
        </button>
      ))}
    </span>
  );
}
