import type { ReactNode } from "react";
import type { IconComponent } from "@/components/icons/icon";

// Las piezas con las que se arma cada sección de Ajustes (mockup v3): filas con ícono, título, una línea de ayuda y el
// control a la derecha; subtítulos chicos; listas con renglones. Sirven en el servidor y en el navegador.

export const settingsInput =
  "border-wiki-glass-line rounded-wiki min-w-0 border bg-[color-mix(in_srgb,var(--wiki-bg)_45%,transparent)] px-2.5 py-1.5 text-sm";
export const settingsSelect =
  "border-wiki-glass-line rounded-wiki h-[1.875rem] min-w-0 max-w-full border bg-[color-mix(in_srgb,var(--wiki-bg)_45%,transparent)] px-2 text-[13px]";
// (las filas van dentro de la ventana: siguen la forma del tema, pero nunca más redondeadas que 12 px)
export const settingsRow =
  "border-wiki-glass-line rounded-[min(12px,var(--wiki-radius-panel))] border bg-[color-mix(in_srgb,var(--wiki-bg)_35%,transparent)]";

export function SubTitle({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <h4 id={id} className="t-label">
      {children}
    </h4>
  );
}

/** Un subgrupo dentro de una sección: su rótulo, una ayuda corta y su contenido. */
export function SubSection({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className="mt-1 flex flex-col gap-2">
      <SubTitle>{title}</SubTitle>
      {hint && <p className="text-wiki-muted -mt-0.5 text-[12.5px]">{hint}</p>}
      {children}
    </section>
  );
}

/** El ícono, el título y la línea de ayuda de una fila (sin la caja). */
export function RowText({
  icon: Icon,
  title,
  hint,
  tight = false,
}: {
  icon?: IconComponent | undefined;
  title: ReactNode;
  hint?: ReactNode;
  /** La fila lleva varios botones: el texto cede lugar antes de que bajen de renglón. */
  tight?: boolean;
}) {
  return (
    <span
      className={`flex flex-1 items-center gap-3 ${tight ? "min-w-28" : "min-w-[min(12rem,100%)]"}`}
    >
      {Icon && <Icon size={18} className="text-wiki-muted shrink-0" />}
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-bold break-words">{title}</span>
        {hint && (
          <span className="text-wiki-muted mt-px block text-[12.5px] break-words">{hint}</span>
        )}
      </span>
    </span>
  );
}

export function Row({
  icon,
  title,
  hint,
  children,
}: {
  icon?: IconComponent;
  title: ReactNode;
  hint?: ReactNode;
  /** El control de la derecha; si no entra al lado, baja al renglón siguiente. */
  children?: ReactNode;
}) {
  return (
    <div
      className={`${settingsRow} flex min-h-[52px] flex-wrap items-center gap-x-3 gap-y-2 px-3.5 py-2`}
    >
      <RowText icon={icon} title={title} hint={hint} />
      {children && (
        <span className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-2">
          {children}
        </span>
      )}
    </div>
  );
}

export function Chip({ tone, children }: { tone?: "gm"; children: ReactNode }) {
  return (
    <span
      className={`inline-flex h-[1.375rem] shrink-0 items-center rounded-full border px-2.5 text-[11.5px] font-bold whitespace-nowrap ${
        tone === "gm"
          ? "border-wiki-gm-line bg-wiki-gm-tint text-wiki-gm border-dashed"
          : "border-wiki-glass-line bg-wiki-control text-wiki-soft"
      }`}
    >
      {children}
    </span>
  );
}

/** La inicial de una persona o un personaje en un círculo. */
export function Initial({ name }: { name: string }) {
  return (
    <span
      aria-hidden
      className="bg-wiki-selected text-wiki-text grid size-[30px] shrink-0 place-items-center rounded-full text-[14px] font-bold uppercase"
    >
      {name.trim().slice(0, 1)}
    </span>
  );
}

/** Lista con renglones separados por una línea. */
export const linedList = "divide-wiki-line flex flex-col divide-y";
export const linedItem =
  "flex min-h-[42px] flex-wrap items-center gap-x-2.5 gap-y-1.5 px-2.5 py-1.5";
