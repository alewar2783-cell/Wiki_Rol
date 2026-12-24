import type { ReactNode } from "react";
import { PencilSimpleIcon } from "@/components/icons/pencil-simple";
import { CaretRightIcon } from "@/components/icons/caret-right";
import type { AbilityNature } from "@/lib/sheets/ability-nature";
import { es } from "@/i18n/es";

// Las piezas del panel de una habilidad y del de un objeto: se abre para leer; lo demás, plegado al editar.

/** Un dato corto del encabezado: categoría, costo, rareza… */
export const panelTag =
  "bg-wiki-control border-wiki-glass-line text-wiki-soft inline-flex max-w-full items-center rounded-full border px-2 py-0.5 text-[11.5px] font-semibold break-words";

/** «Activa» o «Pasiva». */
export function NatureTag({ nature }: { nature: AbilityNature }) {
  return (
    <span
      className={`rounded-full px-2 py-px text-[11.5px] font-bold ${
        nature === "active"
          ? "bg-[color-mix(in_srgb,var(--wiki-accent)_10%,transparent)] text-wiki-accent"
          : "bg-[color-mix(in_srgb,var(--wiki-success)_10%,transparent)] text-wiki-success"
      }`}
    >
      {es.abilities.nature[nature]}
    </span>
  );
}

/** Una parte de la edición, plegada hasta que hace falta. */
export function PanelSection({
  title,
  open = false,
  children,
}: {
  title: string;
  open?: boolean;
  children: ReactNode;
}) {
  return (
    <details
      open={open}
      className="group/section border-wiki-glass-line bg-wiki-bg/30 rounded-[10px] border"
    >
      <summary className="hover:bg-wiki-hover flex min-h-10 cursor-pointer list-none items-center gap-2 rounded-[10px] px-3 text-[13px] font-bold pointer-coarse:min-h-11">
        {title}
        <CaretRightIcon
          size={14}
          aria-hidden
          className="text-wiki-muted ml-auto transition-transform group-open/section:rotate-90 motion-reduce:transition-none"
        />
      </summary>
      <div className="flex flex-col gap-3 px-3 pt-1 pb-3">{children}</div>
    </details>
  );
}

/** «Editar» y «Listo»: pasa de leer a cambiar los datos. */
export function EditToggle({ editing, onToggle }: { editing: boolean; onToggle: () => void }) {
  return (
    <button type="button" aria-pressed={editing} onClick={onToggle} className="btn btn-sm">
      <PencilSimpleIcon size={14} aria-hidden />
      {editing ? es.sheets.hero.done : es.sheets.hero.edit}
    </button>
  );
}
