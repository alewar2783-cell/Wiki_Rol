"use client";

import { type ReactNode, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { XIcon } from "@/components/icons/x";
import { esRoulette } from "@/i18n/roulette";

type Props = {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  /** "card": sin cabecera ni caja, para mostrar la tarjeta de una habilidad. */
  variant?: "sheet" | "card";
};

/** La ventana de la Ruleta. Escape o tocar afuera la cierran; <dialog> deja el foco adentro y lo devuelve al salir. */
export function Sheet({ title, onClose, children, footer, variant = "sheet" }: Props) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = box.current;
    node?.showModal();
    return () => node?.close();
  }, []);
  const isCard = variant === "card";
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
      className={`roulette text-wiki-text m-auto max-h-[90dvh] flex-col p-0 backdrop:bg-black/65 open:flex ${
        isCard
          ? "card-in w-[min(28rem,calc(100vw-24px))] gap-3 overflow-y-auto bg-transparent"
          : "wiki-float bg-wiki-canvas w-[min(32rem,calc(100vw-16px))] max-md:mb-2"
      }`}
    >
      {isCard ? (
        <>
          {children}
          <div className="bg-wiki-canvas sticky bottom-0 rounded-xl p-2">{footer}</div>
        </>
      ) : (
        <>
          <header className="border-wiki-line flex items-center justify-between gap-3 border-b py-1.5 pr-2 pl-4">
            <h2 className="text-lg font-bold">{title}</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label={esRoulette.close}
              className="rounded-wiki text-wiki-muted hover:bg-wiki-hover hover:text-wiki-text grid size-11 place-items-center"
            >
              <XIcon size={20} />
            </button>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">{children}</div>
          {footer ? (
            <footer className="border-wiki-line border-t px-4 py-3">{footer}</footer>
          ) : null}
        </>
      )}
    </dialog>,
    document.body,
  );
}
