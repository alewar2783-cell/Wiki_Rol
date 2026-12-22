"use client";

import Link from "next/link";
import type { DragEvent, ReactNode } from "react";
import { CaretDownIcon } from "@/components/icons/caret-down";
import { CaretRightIcon } from "@/components/icons/caret-right";
import { FileTextIcon } from "@/components/icons/file-text";
import { ImageIcon } from "@/components/icons/image";
import { MusicNotesIcon } from "@/components/icons/music-notes";
import { SquaresFourIcon } from "@/components/icons/squares-four";
import { StackIcon } from "@/components/icons/stack";
import { TreeStructureIcon } from "@/components/icons/tree-structure";
import { es } from "@/i18n/es";
import { filterLoose, type LooseExtras, type LooseKind, looseKinds } from "@/lib/panels/loose";
import type { TreeNode } from "@/server/queries/pages";

const t = es.panels.loose;

const ICONS = {
  page: FileTextIcon,
  canvas: SquaresFourIcon,
  tree: TreeStructureIcon,
  audio: MusicNotesIcon,
  image: ImageIcon,
};

/** «Sin agrupar», al final del árbol: lo que no está en ninguna carpeta, con filtros por tipo. */
export function LooseFolder({
  pages,
  extras,
  kind,
  onKind,
  current,
  open,
  onToggle,
  dropping,
  onDragOver,
  onDrop,
  children,
}: {
  pages: TreeNode[];
  extras: LooseExtras;
  kind: LooseKind | null;
  onKind: (kind: LooseKind | null) => void;
  /** La dirección abierta en el panel activo. */
  current: string;
  open: boolean;
  onToggle: () => void;
  dropping: boolean;
  /** Solo mientras el GM arrastra una página. */
  onDragOver?: (event: DragEvent<HTMLElement>) => void;
  onDrop?: () => void;
  /** Las filas de las páginas, con todo lo que hacen en el árbol. */
  children: (pages: TreeNode[]) => ReactNode;
}) {
  const kinds = looseKinds(pages, extras);
  // Si lo último de ese tipo se movió a una carpeta, el filtro no deja la lista vacía
  const active = kinds.some((one) => one.kind === kind) ? kind : null;
  const shown = filterLoose(pages, extras, active);
  const total = pages.length + extras.boards.length;
  return (
    <section aria-label={t.title} className="mt-1">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        onDragOver={onDragOver}
        onDrop={
          onDrop &&
          ((event) => {
            event.preventDefault();
            onDrop();
          })
        }
        className={`hover:bg-wiki-hover rounded-wiki flex min-h-12 w-full items-center gap-2.5 pr-1 pl-1 text-left md:min-h-[34px] ${
          dropping ? "ring-wiki-accent ring-1" : ""
        }`}
      >
        <span className="text-wiki-muted grid size-7 shrink-0 place-items-center">
          <StackIcon size={18} />
        </span>
        <span className="text-wiki-text/85 min-w-0 flex-1 truncate font-semibold">{t.title}</span>
        <span className="text-wiki-muted text-xs tabular-nums">{total || ""}</span>
        <span className="text-wiki-muted grid w-7 shrink-0 place-items-center">
          {open ? <CaretDownIcon size={14} /> : <CaretRightIcon size={14} />}
        </span>
      </button>
      {open && (
        <div className="border-wiki-border/60 ml-2 border-l pl-1">
          {kinds.length > 1 && (
            <div
              role="group"
              aria-label={t.filter}
              className="flex flex-wrap gap-1 px-1 pt-1 pb-1.5"
            >
              {[null, ...kinds].map((one) => {
                const Icon = one && ICONS[one.kind];
                return (
                  <button
                    key={one?.kind ?? "all"}
                    type="button"
                    aria-pressed={active === (one?.kind ?? null)}
                    aria-label={one ? t.option(t.kinds[one.kind], one.count) : t.all}
                    onClick={() => onKind(one?.kind ?? null)}
                    className="border-wiki-glass-line text-wiki-muted hover:text-wiki-text aria-pressed:bg-wiki-selected aria-pressed:text-wiki-text aria-pressed:border-wiki-glass-line-strong flex min-h-11 items-center gap-1 rounded-full border px-2.5 text-xs font-semibold md:min-h-6.5 md:px-2"
                  >
                    {Icon && <Icon size={13} aria-hidden />}
                    {one ? t.kinds[one.kind] : t.all}
                    {one && <span className="font-normal tabular-nums">{one.count}</span>}
                  </button>
                );
              })}
            </div>
          )}
          {total === 0 && <p className="text-wiki-muted px-2 py-1 text-xs">{t.empty}</p>}
          {shown.pages.length > 0 && children(shown.pages)}
          {shown.boards.length > 0 && (
            <ul>
              {shown.boards.map((board) => {
                const Icon = ICONS[board.kind];
                const here = current === board.href;
                return (
                  <li key={board.id}>
                    <Link
                      href={board.href}
                      draggable={false}
                      aria-current={here ? "page" : undefined}
                      className={`rounded-wiki flex min-h-12 items-center gap-2.5 px-1 md:min-h-[34px] ${
                        here ? "bg-wiki-selected" : "hover:bg-wiki-hover"
                      }`}
                    >
                      <span className="text-wiki-muted grid size-7 shrink-0 place-items-center">
                        <Icon size={18} />
                      </span>
                      <span className="min-w-0 flex-1 truncate" title={board.title}>
                        {board.title}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
