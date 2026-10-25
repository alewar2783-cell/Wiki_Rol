"use client";

import { Copy, GripVertical, Trash2 } from "lucide-react";
import type { DragEvent } from "react";
import { es } from "@/i18n/es";
import { blockCatalog } from "@/lib/blocks/catalog";
import type { BlockType } from "@/lib/blocks/schema";
import { turnIntoTypes } from "@/lib/blocks/text-blocks";

type Props = {
  type: string;
  open: boolean;
  onToggle: () => void;
  onTurnInto: (type: BlockType) => void;
  /** Estilos posibles (panel, aviso) y el actual. */
  variants?: readonly string[];
  variant?: string;
  onVariant?: (variant: string) => void;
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
        <GripVertical size={14} />
      </button>
      {open && (
        <>
          {/* Fondo invisible: un clic fuera cierra el menú */}
          <div className="fixed inset-0 z-10" onClick={onToggle} aria-hidden />
          <div
            role="menu"
            className="border-wiki-border bg-wiki-panel rounded-wiki absolute top-full left-0 z-20 mt-1 w-56 border p-1 text-sm shadow-lg"
          >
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
              <Copy size={12} /> {es.blocks.duplicate}
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={onDelete}
              className="rounded-wiki hover:bg-wiki-canvas text-wiki-danger flex w-full items-center gap-2 px-2 py-1 text-left"
            >
              <Trash2 size={12} /> {es.blocks.delete}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
