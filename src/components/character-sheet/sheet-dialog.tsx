"use client";

import { XIcon } from "@/components/icons/x";
import { type ReactNode, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { es } from "@/i18n/es";

/** Una ventana chica en el medio de la pantalla (en el celular, desde abajo). Escape o tocar afuera la cierran. */
export function SheetDialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    // <dialog> modal: el foco queda adentro y vuelve al botón que la abrió
    const node = box.current;
    node?.showModal();
    return () => node?.close();
  }, []);
  return createPortal(
    <dialog
      ref={box}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="text-wiki-text wiki-float bg-wiki-canvas m-auto max-h-[85dvh] w-[min(460px,calc(100vw-24px))] flex-col p-0 backdrop:bg-black/50 open:flex max-md:mb-3"
    >
      <header className="border-wiki-line flex items-center justify-between gap-2 border-b py-2 pr-2 pl-4">
        <h2 className="text-[15px] font-bold">{title}</h2>
        <button
          type="button"
          aria-label={es.sheets.bar.close}
          onClick={onClose}
          className="text-wiki-muted hover:text-wiki-text hover:bg-wiki-hover rounded-wiki grid size-9 place-items-center pointer-coarse:size-11"
        >
          <XIcon size={18} aria-hidden />
        </button>
      </header>
      <div className="flex min-h-0 flex-col gap-3 overflow-y-auto p-4">{children}</div>
    </dialog>,
    document.body,
  );
}
