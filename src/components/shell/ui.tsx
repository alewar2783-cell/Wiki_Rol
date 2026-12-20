"use client";

import Link from "next/link";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import type { IconComponent } from "@/components/icons/icon";

// Las piezas chicas de la barra, la lista y los paneles: botón de ícono, menú y opción de menú.

const iconButton =
  "text-wiki-muted hover:bg-wiki-hover hover:text-wiki-text aria-expanded:bg-wiki-hover aria-expanded:text-wiki-text relative grid shrink-0 place-items-center rounded-wiki disabled:opacity-30";
const size = { sm: "size-10 md:size-7", md: "size-11 md:size-9" };

type IconButtonProps = {
  icon: IconComponent;
  label: string;
  onClick?: () => void;
  small?: boolean;
  className?: string;
  disabled?: boolean;
  iconSize?: number;
};

export function IconButton({
  icon: Icon,
  label,
  onClick,
  small = false,
  className = "",
  disabled,
  iconSize,
}: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={`${iconButton} ${small ? size.sm : size.md} ${className}`}
    >
      <Icon size={iconSize ?? (small ? 18 : 20)} />
    </button>
  );
}

/** Un botón que abre un panel flotante. Se cierra con Escape, al tocar afuera y al elegir una opción. */
export function Menu({
  label,
  trigger,
  triggerClass,
  children,
  align = "left",
  up = false,
  keepOpen = false,
  width = "min-w-58",
}: {
  label: string;
  trigger: ReactNode;
  triggerClass?: string;
  children: ReactNode;
  align?: "left" | "right" | "right-then-left";
  up?: boolean;
  /** Elegir algo no lo cierra (filtros). */
  keepOpen?: boolean;
  width?: string;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={root} className="relative flex">
      <button
        ref={button}
        type="button"
        aria-label={label}
        title={label}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen((current) => !current)}
        className={triggerClass ?? `${iconButton} ${size.md}`}
      >
        {trigger}
      </button>
      {open && (
        <div
          id={id}
          role="group"
          aria-label={label}
          onClick={(event) => {
            // keepOpen: el menú sigue abierto al elegir, salvo en lo marcado con data-menu-close (lo que lleva a otro lado)
            const closer = keepOpen ? "[data-menu-close]" : "a[href], button";
            if ((event.target as Element).closest(closer)) setOpen(false);
          }}
          className={`wiki-float absolute z-50 max-h-[min(36rem,75dvh)] max-w-[calc(100vw-1rem)] overflow-y-auto p-1.5 text-[15px] ${width} ${
            align === "right"
              ? "right-0"
              : align === "right-then-left"
                ? "right-0 md:right-auto md:left-0"
                : "left-0"
          } ${up ? "bottom-[calc(100%+6px)]" : "top-[calc(100%+4px)]"}`}
        >
          {children}
        </div>
      )}
    </div>
  );
}

export const menuIconTrigger = (small = false) => `${iconButton} ${small ? size.sm : size.md}`;

const option =
  "hover:bg-wiki-hover flex min-h-11 w-full items-center gap-2.5 rounded px-2.5 text-left whitespace-nowrap md:min-h-9 disabled:opacity-40";

export function MenuOption({
  icon: Icon,
  children,
  onClick,
  href,
  disabled,
}: {
  icon?: IconComponent;
  children: ReactNode;
  onClick?: () => void;
  href?: string | undefined;
  disabled?: boolean;
}) {
  const body = (
    <>
      {Icon && <Icon size={18} className="text-wiki-muted shrink-0" />}
      <span className="min-w-0 flex-1 truncate">{children}</span>
    </>
  );
  return href ? (
    <Link href={href} className={option}>
      {body}
    </Link>
  ) : (
    <button type="button" onClick={onClick} disabled={disabled} className={option}>
      {body}
    </button>
  );
}

export const MenuLabel = ({ children }: { children: ReactNode }) => (
  <p className="text-wiki-muted px-2.5 pt-2 pb-1 text-[12.5px] font-semibold">{children}</p>
);
export const MenuSeparator = () => <hr className="border-wiki-line my-1.5" />;
