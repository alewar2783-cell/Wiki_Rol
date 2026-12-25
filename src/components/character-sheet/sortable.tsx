"use client";

import { createContext, type CSSProperties, type ReactNode, use, useRef, useState } from "react";
import { type DragKind, box, usePointerDrag } from "@/components/editor/use-block-drag";
import { CaretLeftIcon } from "@/components/icons/caret-left";
import { CaretRightIcon } from "@/components/icons/caret-right";
import { DotsSixVerticalIcon } from "@/components/icons/dots-six-vertical";
import { sheetOrder } from "@/i18n/sheet-order";
import {
  type Arrangement,
  hasOwnOrder,
  type OrderArea,
  placeInOrder,
  resetOrder,
  stepInOrder,
} from "@/lib/sheets/arrangement";
import { pickSortTarget, type SortTarget } from "./sort-target";

// Ordenar a mano cualquier parte de la ficha: una lista (SortList), sus filas (SortItem) y el asa de cada una
// (SortHandle). Se arrastra con el ratón o el dedo; con el teclado, las flechas; con un toque en el asa, dos botones.

/** Qué se ordena: el asa solo sirve en la lista de lo suyo (un campo no arrastra el módulo donde está). */
type SortKind = "module" | "field" | "block" | "card" | "category" | "ability" | "item";

const ROWS: DragKind<SortTarget> = {
  row: "[data-sort-row]",
  root: "[data-sort-list]",
  locate: ({ id, root, x, y }) =>
    pickSortTarget(
      [...root.querySelectorAll<HTMLElement>("[data-sort-row]")]
        .filter((row) => row.closest("[data-sort-list]") === root && row.offsetParent)
        .map((row) => box(row.dataset.sortRow ?? "", row)),
      id,
      x,
      y,
    ),
};

type Sorting = {
  kind: SortKind;
  ids: readonly string[];
  dragId: string | null;
  drop: SortTarget | null;
  start: ReturnType<typeof usePointerDrag>["start"];
  order: (ids: string[]) => void;
};

const SortContext = createContext<Sorting | null>(null);

type Tag = "div" | "ul" | "tbody";

export function SortList({
  as: Element = "div",
  kind,
  ids,
  onOrder,
  className,
  children,
}: {
  as?: Tag;
  kind: SortKind;
  /** Lo que se puede mover, tal como se ve. Lo que no esté aquí se dibuja, pero no se mueve ni recibe nada. */
  ids: readonly string[];
  /** Los mismos ids en su orden nuevo; sin él, la lista solo se mira. */
  onOrder: ((ids: string[]) => void) | null | undefined;
  className?: string;
  children: ReactNode;
}) {
  const { dragId, drop, start } = usePointerDrag<SortTarget>((id, target) => {
    const next = placeInOrder(ids, id, target.id, target.side);
    if (next.some((one, index) => one !== ids[index])) onOrder?.(next);
  }, ROWS);
  return (
    <SortContext value={onOrder ? { kind, ids, dragId, drop, start, order: onOrder } : null}>
      <Element data-sort-list={kind} className={className}>
        {children}
      </Element>
    </SortContext>
  );
}

export function SortItem({
  as = "div",
  id,
  children,
  ...rest
}: {
  as?: "div" | "li" | "tr" | "section";
  id: string;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
  "aria-label"?: string;
  "data-sheet-item"?: string;
}) {
  const sort = use(SortContext);
  const Element = as as "div";
  const movable = sort?.ids.includes(id);
  const drop = movable && sort?.drop?.id === id ? sort.drop : null;
  return (
    <Element
      {...rest}
      data-sort-row={movable ? id : undefined}
      data-sort-dragging={movable && sort?.dragId === id ? "" : undefined}
      data-sort-drop={drop ? `${drop.axis}-${drop.side}` : undefined}
    >
      {children}
    </Element>
  );
}

const KEY_STEPS: Record<string, 1 | -1 | undefined> = {
  ArrowUp: -1,
  ArrowLeft: -1,
  ArrowDown: 1,
  ArrowRight: 1,
};

const handleBox =
  "text-wiki-muted hover:bg-wiki-hover hover:text-wiki-text rounded-wiki grid size-7 shrink-0 place-items-center disabled:opacity-40 pointer-coarse:size-11";

export function SortHandle({
  kind,
  id,
  label,
  className = "",
}: {
  kind: SortKind;
  id: string;
  label: string;
  className?: string;
}) {
  const sort = use(SortContext);
  const handle = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const index = sort?.kind === kind ? sort.ids.indexOf(id) : -1;
  if (!sort || index < 0 || sort.ids.length < 2) return null;
  const step = (by: 1 | -1) => {
    const target = index + by;
    if (target < 0 || target >= sort.ids.length) return;
    sort.order(stepInOrder(sort.ids, id, by));
  };
  const arrow = (by: 1 | -1) => (
    <button
      type="button"
      aria-label={by < 0 ? sheetOrder.before(label) : sheetOrder.after(label)}
      disabled={by < 0 ? index === 0 : index === sort.ids.length - 1}
      onClick={() => step(by)}
      className={handleBox}
    >
      {by < 0 ? <CaretLeftIcon size={14} aria-hidden /> : <CaretRightIcon size={14} aria-hidden />}
    </button>
  );
  return (
    <span className={`inline-flex shrink-0 items-center ${className}`}>
      {open && arrow(-1)}
      <button
        ref={handle}
        type="button"
        aria-label={sheetOrder.move(label, index + 1, sort.ids.length)}
        aria-expanded={open}
        title={sheetOrder.moveHint}
        onPointerDown={(event) => sort.start(event, id)}
        onClick={() => setOpen(!open)}
        onKeyDown={(event) => {
          const by = KEY_STEPS[event.key];
          if (!by) return;
          event.preventDefault();
          step(by);
          // Al cambiar de lugar, el navegador puede soltar el foco
          requestAnimationFrame(() => handle.current?.focus());
        }}
        className={`${handleBox} cursor-grab touch-none`}
      >
        <DotsSixVerticalIcon size={16} aria-hidden />
      </button>
      {open && arrow(1)}
    </span>
  );
}

/** «Volver al orden original» de una parte de la ficha; no se ve si nadie la ordenó. */
export function ResetOrder({
  area,
  arrangement,
  change,
}: {
  area: OrderArea;
  arrangement: Arrangement;
  change: (edit: (current: Arrangement) => Arrangement) => void;
}) {
  if (!hasOwnOrder(arrangement, area)) return null;
  return (
    <button
      type="button"
      onClick={() => {
        if (window.confirm(sheetOrder.resetConfirm)) change((current) => resetOrder(current, area));
      }}
      className="btn btn-sm btn-quiet self-start"
    >
      {area === "sheet" ? sheetOrder.resetSheet : sheetOrder.reset}
    </button>
  );
}
