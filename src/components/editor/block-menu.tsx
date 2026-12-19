"use client";

import { CopyIcon } from "@/components/icons/copy";
import { DotsSixVerticalIcon } from "@/components/icons/dots-six-vertical";
import { TrashIcon } from "@/components/icons/trash";
import type { DragEvent } from "react";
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
  onDragStart: (event: DragEvent<HTMLButtonElement>) => void;
  onDragEnd: () => void;
};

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
  onDragStart,
  onDragEnd,
}: Props) {
  const targets = blockCatalog.filter((item) => turnIntoTypes.has(item.key));

  return (
    <div className="relative">
      <button
        type="button"
        draggable
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onClick={onToggle}
        aria-label={es.blocks.menuLabel}
        aria-expanded={open}
        title={es.blocks.menuLabel}
        className="text-wiki-muted hover:text-wiki-text hover:bg-wiki-panel rounded-wiki flex h-6 w-5 cursor-grab items-center justify-center focus:opacity-100 active:cursor-grabbing md:opacity-0 md:group-hover:opacity-100"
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
                    className={`rounded-wiki hover:bg-wiki-canvas block w-full px-2 py-1 text-left ${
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
                    className={`rounded-wiki hover:bg-wiki-canvas block w-full px-2 py-1 text-left ${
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
              className="rounded-wiki hover:bg-wiki-canvas flex w-full items-center gap-2 px-2 py-1 text-left"
            >
              <CopyIcon size={12} /> {es.blocks.duplicate}
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={onDelete}
              className="rounded-wiki hover:bg-wiki-canvas text-wiki-danger flex w-full items-center gap-2 px-2 py-1 text-left"
            >
              <TrashIcon size={12} /> {es.blocks.delete}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
