import type { ButtonHTMLAttributes } from "react";
import type { IconComponent } from "@/components/icons/icon";
import type { SurfaceColor } from "@/lib/surface/types";

export const COLOR_CLASS: Record<SurfaceColor, string> = {
  muted: "text-wiki-muted",
  link: "text-wiki-link",
  success: "text-wiki-success",
  warning: "text-wiki-warning",
  danger: "text-wiki-danger",
};

export const FIELD_CLASS =
  "border-wiki-border bg-wiki-panel text-wiki-text min-h-9 max-w-full min-w-0 rounded border px-2 text-sm";

/** Botón con ícono solo (o ícono y texto), con nombre para lectores de pantalla y tamaño para el dedo. */
export function SurfaceButton({
  icon: Icon,
  label,
  text,
  pressed,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  icon: IconComponent;
  label: string;
  text?: string;
  pressed?: boolean;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={text ? undefined : label}
      aria-pressed={pressed}
      className={`border-wiki-border inline-flex h-9 min-w-9 shrink-0 items-center justify-center gap-1 rounded border px-2 text-sm disabled:opacity-40 ${
        pressed ? "bg-wiki-selected text-wiki-accent" : "bg-wiki-panel text-wiki-text"
      } ${className}`}
      {...props}
    >
      <Icon size={18} />
      {text}
    </button>
  );
}
