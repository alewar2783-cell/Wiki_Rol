"use client";

import { CopyIcon } from "@/components/icons/copy";
import { DotsSixVerticalIcon } from "@/components/icons/dots-six-vertical";
import { PlusIcon } from "@/components/icons/plus";
import { TrashIcon } from "@/components/icons/trash";
import type { PointerEvent } from "react";
import { es } from "@/i18n/es";
import { blockCatalog } from "@/lib/blocks/catalog";
import type { BlockType } from "@/lib/blocks/schema";
import { turnIntoTypes } from "@/lib/blocks/text-blocks";
import type { AudienceGroups, VisibilityValue } from "@/lib/visibility";
import { VisibilityPicker } from "../visibility/visibility-picker";

type Props = {
  type: string;
  open: boolean;
  onToggle: () => void;
  onTurnInto: (type: BlockType) => void;
  /** Estilos posibles (panel, aviso) y el actual. */
  variants?: readonly string[];
  variant?: string;
  onVariant?: (variant: string) => void;
  /** "¿Quién lo ve?" (PERM-04). Sin él (diario de un jugador), no se muestra. */
  visibility?: {
    value: VisibilityValue;
    groups: AudienceGroups;
    inheritLabel: string;
    onChange: (value: VisibilityValue) => void;
  };
  /** En una entrada pública del diario: "Privado: solo tú y el GM" (F6.2). */
  privateToggle?: { value: boolean; onChange: (on: boolean) => void };
  onDuplicate: () => void;
  onDelete: () => void;
  /** El puntero (ratón o dedo) se apoyó en el asa: puede ser un toque (menú) o el inicio de un arrastre. */
  onGrab: (event: PointerEvent<HTMLButtonElement>) => void;
  /** «+»: añadir un bloque debajo y elegir su tipo. */
  onAdd: () => void;
  /** Dentro de un contenedor: solo el asa (sin «+»), para no ensanchar la sangría. */
  compact?: boolean;
};

/** Los botones de la izquierda del bloque: 44 px de alto con el dedo, discretos y angostos con el ratón
 * (caben en el margen junto a la barra lateral). */
const HANDLE =
  "text-wiki-muted hover:text-wiki-text hover:bg-wiki-hover rounded-wiki flex h-6 items-center justify-center focus-visible:opacity-100 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-8";
/** Con ratón, solo al pasar sobre el bloque; con el dedo (sin hover) siempre a la vista. */
const SHOW_ON_HOVER =
  "[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100";

// El asa ⋮⋮ a la izquierda de cada bloque (ED-14): clic = menú, arrastrar = mover (ED-02).
export function BlockMenu({
  type,
  open,
  onToggle,
  onTurnInto,
  variants,
  variant,
  onVariant,
  visibility,
  privateToggle,
  onDuplicate,
  onDelete,
  onGrab,
  onAdd,
  compact = false,
}: Props) {
  const targets = blockCatalog.filter((item) => turnIntoTypes.has(item.key));

  return (
    <div
      className="block-controls relative flex shrink-0 items-start"
      data-compact={compact || undefined}
    >
      {!compact && (
        <button
          type="button"
          onClick={onAdd}
          aria-label={es.blocks.add}
          title={es.blocks.add}
          className={`block-add ${HANDLE} ${SHOW_ON_HOVER} w-[1.125rem]`}
        >
          <PlusIcon size={14} />
        </button>
      )}
      <button
        type="button"
        onPointerDown={onGrab}
        onClick={onToggle}
        onContextMenu={(event) => event.preventDefault()}
        aria-label={es.blocks.menuLabel}
        aria-expanded={open}
        title={es.blocks.menuLabel}
        // touch-action: none → con el dedo, arrastrar el asa mueve el bloque en vez de desplazar la página
        className={`${HANDLE} ${SHOW_ON_HOVER} w-3.5 cursor-grab touch-none select-none active:cursor-grabbing`}
      >
        <DotsSixVerticalIcon size={14} />
      </button>
      {open && (
        <>
          {/* Fondo invisible: un clic fuera cierra el menú */}
          <div className="fixed inset-0 z-10" onClick={onToggle} aria-hidden />
          <div
            role="menu"
            className="border-wiki-border bg-wiki-panel rounded-wiki absolute top-full left-0 z-20 mt-1 w-64 border p-1 text-sm shadow-lg"
          >
            {visibility && (
              <>
                <div className="px-2 py-1">
                  <VisibilityPicker
                    value={visibility.value}
                    groups={visibility.groups}
                    inheritLabel={visibility.inheritLabel}
                    onChange={visibility.onChange}
                  />
                </div>
                <hr className="border-wiki-border my-1" />
              </>
            )}
            {privateToggle && (
              <>
                <label className="flex items-start gap-2 px-2 py-1">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={privateToggle.value}
                    onChange={(event) => privateToggle.onChange(event.target.checked)}
                  />
                  <span>
                    {es.journals.privateBlockToggle}
                    <span className="text-wiki-muted block text-xs">
                      {es.journals.privateBlockHint}
                    </span>
                  </span>
                </label>
                <hr className="border-wiki-border my-1" />
              </>
            )}
            {turnIntoTypes.has(type) && (
              <>
                <p className="text-wiki-muted px-2 py-1 text-xs tracking-wide uppercase">
                  {es.blocks.turnInto}
                </p>
                {targets.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    role="menuitem"
                    onClick={() => onTurnInto(item.type)}
                    className={`rounded-wiki hover:bg-wiki-hover block w-full px-2 py-1 text-left [@media(pointer:coarse)]:py-2.5 ${
                      item.type === type ? "text-wiki-accent" : ""
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
                <hr className="border-wiki-border my-1" />
              </>
            )}
            {variants && onVariant && (
              <>
                <p className="text-wiki-muted px-2 py-1 text-xs tracking-wide uppercase">
                  {es.blocks.style}
                </p>
                {variants.map((option) => (
                  <button
                    key={option}
                    type="button"
                    role="menuitem"
                    onClick={() => onVariant(option)}
                    className={`rounded-wiki hover:bg-wiki-hover block w-full px-2 py-1 text-left [@media(pointer:coarse)]:py-2.5 ${
                      option === variant ? "text-wiki-accent" : ""
                    }`}
                  >
                    {es.blocks.variants[option] ?? option}
                  </button>
                ))}
                <hr className="border-wiki-border my-1" />
              </>
            )}
            <button
              type="button"
              role="menuitem"
              onClick={onDuplicate}
              className="rounded-wiki hover:bg-wiki-hover flex w-full items-center gap-2 px-2 py-1 text-left [@media(pointer:coarse)]:py-2.5"
            >
              <CopyIcon size={12} /> {es.blocks.duplicate}
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={onDelete}
              className="rounded-wiki hover:bg-wiki-hover text-wiki-danger flex w-full items-center gap-2 px-2 py-1 text-left [@media(pointer:coarse)]:py-2.5"
            >
              <TrashIcon size={12} /> {es.blocks.delete}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
