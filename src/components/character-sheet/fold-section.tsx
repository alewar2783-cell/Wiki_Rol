"use client";

import { CaretDownIcon } from "@/components/icons/caret-down";
import type { ReactNode } from "react";
import { es } from "@/i18n/es";
import { useSheetLayout } from "./use-sheet-layout";

// Una sección de una pestaña de la ficha: título grande con una línea debajo, un contador y, a
// la derecha, sus botones y la flecha para plegarla. Lo plegado se recuerda por ficha, en este dispositivo.

export function FoldSection({
  sheetId,
  foldKey,
  title,
  icon,
  count,
  actions,
  children,
  className = "",
  small = false,
  sub = false,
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
  /** Un grupo dentro de una lista (Principales, Hechizos…): título chico, sin línea. */
  small?: boolean;
  /** Un grupo dentro de otro grupo: título todavía más chico. */
  sub?: boolean;
}) {
  const layout = useSheetLayout(sheetId);
  const key = `section:${foldKey}`;
  const folded = layout.folded(key);
  return (
    <section aria-label={title} className={`flex flex-col ${className}`}>
      <SectionHeading
        icon={icon}
        count={count}
        className={folded ? "" : small ? "mb-1.5" : "mb-3"}
        small={small}
        sub={sub}
        actions={
          <>
            {actions}
            <button
              type="button"
              onClick={() => layout.toggleFold(key)}
              aria-expanded={!folded}
              aria-label={folded ? es.sheets.layout.unfold : es.sheets.layout.fold}
              title={folded ? es.sheets.layout.unfold : es.sheets.layout.fold}
              className="text-wiki-muted hover:bg-wiki-hover hover:text-wiki-text rounded-wiki -mr-1 grid size-7 shrink-0 place-items-center pointer-coarse:size-11"
            >
              <CaretDownIcon
                size={16}
                aria-hidden
                className={`transition-transform motion-reduce:transition-none ${folded ? "-rotate-90" : ""}`}
              />
            </button>
          </>
        }
      >
        {title}
      </SectionHeading>
      {!folded && children}
    </section>
  );
}

/** El título de una sección de la ficha: ícono, nombre, contador y botones, con una línea debajo. */
export function SectionHeading({
  children,
  icon,
  count,
  actions,
  small = false,
  sub = false,
  className = "",
}: {
  children: ReactNode;
  icon?: ReactNode;
  count?: ReactNode;
  actions?: ReactNode;
  /** Un grupo dentro de una lista: más chico, con la letra del cuerpo y sin línea. */
  small?: boolean;
  sub?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`flex flex-wrap items-center gap-x-2.5 gap-y-1.5 ${small ? "" : "border-wiki-line min-h-10 border-b pb-2"} ${className}`}
    >
      {icon && <span className="text-wiki-muted flex shrink-0">{icon}</span>}
      <h2
        className={`min-w-0 leading-tight font-bold ${
          sub
            ? "text-wiki-soft text-sm"
            : small
              ? "text-wiki-text text-[17px]"
              : "font-display text-wiki-title text-[21px]"
        }`}
      >
        {children}
      </h2>
      {count !== undefined && (
        <span className="text-wiki-muted text-[13px] font-semibold tabular-nums">{count}</span>
      )}
      {actions && <span className="ml-auto flex flex-wrap items-center gap-1.5">{actions}</span>}
    </div>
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
      className="border-wiki-glass-line bg-wiki-bg/45 rounded-wiki inline-flex max-w-full shrink-0 gap-0.5 overflow-x-auto border p-[3px] [scrollbar-width:none]!"
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={`text-wiki-muted hover:text-wiki-text aria-pressed:bg-wiki-selected aria-pressed:text-wiki-text flex items-center gap-1.5 rounded-[calc(var(--wiki-radius)-3px)] px-2.5 text-xs font-bold whitespace-nowrap pointer-coarse:h-10 ${
            small ? "h-6" : "h-[26px]"
          }`}
        >
          {option.icon}
          {option.label}
        </button>
      ))}
    </span>
  );
}
