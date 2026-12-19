"use client";

import { ListIcon } from "@/components/icons/list";
import { XIcon } from "@/components/icons/x";
import { usePathname } from "next/navigation";
import { type MouseEvent, type ReactNode, useEffect, useState } from "react";
import { es } from "@/i18n/es";

// El botón ☰ de la barra superior (móvil) abre el panel lateral como un cajón.
const OPEN_MENU_EVENT = "wiki:open-menu";

export function MenuButton() {
  return (
    <button
      type="button"
      aria-label={es.shell.openMenu}
      onClick={() => window.dispatchEvent(new Event(OPEN_MENU_EVENT))}
      className="text-wiki-muted hover:text-wiki-text rounded-wiki p-2 md:hidden"
    >
      <ListIcon size={20} />
    </button>
  );
}

/** El cajón del móvil: el mismo panel lateral del escritorio (árbol, diario, ajustes…). */
export function MobileDrawer({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  // Al ir a otra página se cierra solo
  const [seenPath, setSeenPath] = useState(pathname);
  if (seenPath !== pathname) {
    setSeenPath(pathname);
    setOpen(false);
  }

  useEffect(() => {
    const onOpen = () => setOpen(true);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener(OPEN_MENU_EVENT, onOpen);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener(OPEN_MENU_EVENT, onOpen);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  // Tocar un enlace del cajón también lo cierra (aunque sea la página en la que ya estás)
  const closeOnLink = (event: MouseEvent) => {
    if ((event.target as Element).closest("a[href]")) setOpen(false);
  };

  // Siempre montado (oculto si está cerrado): el árbol recuerda qué carpetas abriste
  return (
    <div className={open ? "md:hidden" : "hidden"}>
      <div aria-hidden onClick={() => setOpen(false)} className="fixed inset-0 z-30 bg-black/50" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={es.shell.navigation}
        onClick={closeOnLink}
        className="bg-wiki-canvas border-wiki-border fixed inset-y-0 left-0 z-40 flex w-[min(20rem,85vw)] flex-col border-r shadow-2xl"
      >
        <div className="border-wiki-border flex h-14 shrink-0 items-center justify-end border-b px-3">
          <button
            type="button"
            aria-label={es.shell.closeMenu}
            onClick={() => setOpen(false)}
            className="text-wiki-muted hover:text-wiki-text rounded-wiki p-2"
          >
            <XIcon size={20} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}
