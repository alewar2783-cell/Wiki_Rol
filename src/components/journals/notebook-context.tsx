"use client";

import { CaretRightIcon } from "@/components/icons/caret-right";
import { createContext, type ReactNode, useContext } from "react";

// Lo que comparten las partes del cuaderno: qué está plegado, qué se busca y, para su autor, lo
// que necesita para mover días entre capítulos.

/** Sin tildes ni mayúsculas, como la búsqueda de la wiki. */
export function normalize(text: string) {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export type NotebookSectionRef = {
  id: string;
  title: string;
  isChapter: boolean;
  /** Con qué compañeros está compartida (nombres). Vacío: privada. */
  readers: string[];
};

export type NotebookWriter = {
  worldSlug: string;
  folderId: string;
  /** La sección que tiene el editor montado. */
  editingId: string | null;
  sections: NotebookSectionRef[];
  nextDay: number;
};

type NotebookState = {
  needle: string;
  isOpen: (key: string) => boolean;
  toggle: (key: string) => void;
  writer: NotebookWriter | null;
  /** Abrir el editor de una sección, ubicado en un día. */
  write: (sectionId: string, blockId: string | null) => void;
};

export const NotebookContext = createContext<NotebookState>({
  needle: "",
  isOpen: () => false,
  toggle: () => {},
  writer: null,
  write: () => {},
});

export const useNotebook = () => useContext(NotebookContext);

/** Algo plegable del cuaderno. Lo plegado no se dibuja: así un diario largo carga liviano. */
export function Fold({
  foldKey,
  title,
  searchText = "",
  meta,
  actions,
  children,
  className = "",
  anchorId,
  forceOpen = false,
}: {
  foldKey: string;
  title: string;
  searchText?: string;
  meta?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  anchorId?: string;
  forceOpen?: boolean;
}) {
  const { needle, isOpen, toggle } = useNotebook();
  // Al buscar solo se despliega lo que coincide
  const open =
    forceOpen || (needle ? normalize(`${title} ${searchText}`).includes(needle) : isOpen(foldKey));
  return (
    <div id={anchorId} className={`scroll-mt-20 ${className}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
        <h4 className="max-w-full min-w-0 flex-[1_1_auto]">
          <button
            type="button"
            aria-expanded={open}
            onClick={() => toggle(foldKey)}
            className="hover:text-wiki-link flex min-h-7 w-full items-center gap-2 text-left text-sm font-bold pointer-coarse:min-h-11"
          >
            <CaretRightIcon
              size={14}
              aria-hidden
              className={`text-wiki-muted shrink-0 transition-transform motion-reduce:transition-none ${open ? "rotate-90" : ""}`}
            />
            <span className="min-w-0 break-words">{title}</span>
          </button>
        </h4>
        {meta && <span className="text-wiki-muted pl-6 text-xs">{meta}</span>}
      </div>
      {open && (
        <div className="flex flex-col gap-2 pt-1.5 pb-1 pl-6">
          {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
          {children}
        </div>
      )}
    </div>
  );
}
