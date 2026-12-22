"use client";

import { type ReactNode, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { XIcon } from "@/components/icons/x";
import { es } from "@/i18n/es";

const WIDTH = 352; // 22rem
const GAP = 6;
const EDGE = 8;

/**
 * Un botón de la cabecera de la página con su ventanita. Usa el `popover` del navegador: Escape y tocar afuera la
 * cierran, el foco vuelve al botón y ningún panel con desplazamiento la recorta. En el celular es una hoja que sube desde
 * abajo. El contenido se dibuja recién al abrirla.
 *
 * Con `drawer` es un cajón al costado que no se cierra al tocar la página: deja seguir leyendo o escribiendo con las
 * herramientas a la vista.
 */
export function HeaderPopover({
  label,
  title,
  trigger,
  triggerClass,
  closeOn = "",
  drawer = false,
  children,
}: {
  /** Nombre accesible del botón. */
  label: string;
  /** Título de la ventanita. */
  title: string;
  trigger: ReactNode;
  triggerClass: string;
  /** Cuando este texto cambia (ya se guardó lo que se vino a hacer), se cierra sola. */
  closeOn?: string;
  drawer?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();

  // Al cambiar `closeOn` y también al irse a otra página (Next la deja guardada, oculta): nunca vuelve abierta
  useEffect(() => {
    const element = panel.current;
    return () => {
      if (element?.matches(":popover-open")) element.hidePopover();
    };
  }, [closeOn]);

  useLayoutEffect(() => {
    if (!open || drawer) return;
    const place = () => {
      const element = panel.current;
      const anchor = button.current?.getBoundingClientRect();
      if (!element || !anchor) return;
      if (!window.matchMedia("(min-width: 768px)").matches) {
        element.removeAttribute("style"); // la hoja del celular la ubican las clases
        return;
      }
      const below = window.innerHeight - anchor.bottom - GAP - EDGE;
      const above = anchor.top - GAP - EDGE;
      const up = below < 260 && above > below;
      const left = Math.max(EDGE, Math.min(anchor.left, window.innerWidth - WIDTH - EDGE));
      element.style.left = `${left}px`;
      element.style.top = up ? "auto" : `${anchor.bottom + GAP}px`;
      element.style.bottom = up ? `${window.innerHeight - anchor.top + GAP}px` : "auto";
      element.style.maxHeight = `${Math.max(160, Math.min(up ? above : below, 576))}px`;
    };
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [open, drawer]);

  // Escape solo lo atiende el navegador en las ventanitas que se cierran al tocar afuera. Se escucha en el documento porque al
  // guardar un formulario se redibuja y el foco queda suelto; si está en otra parte de la página, Escape es de ella
  useEffect(() => {
    if (!open || !drawer) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      const focus = document.activeElement;
      const mine =
        !focus ||
        focus === document.body ||
        focus === button.current ||
        panel.current?.contains(focus);
      if (!mine) return;
      event.preventDefault();
      panel.current?.hidePopover();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, drawer]);

  return (
    <>
      <button
        ref={button}
        type="button"
        popoverTarget={id}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={label}
        className={triggerClass}
      >
        {trigger}
      </button>
      <div
        ref={panel}
        id={id}
        popover={drawer ? "manual" : "auto"}
        role="dialog"
        aria-label={title}
        tabIndex={-1}
        onBeforeToggle={(event) => {
          if (event.target === event.currentTarget && event.newState === "open") setOpen(true);
        }}
        onToggle={(event) => {
          if (event.target !== event.currentTarget) return;
          if (event.newState === "open") panel.current?.focus({ preventScroll: true });
          // Recién acá se saca el contenido: si se va antes, el navegador no devuelve el foco al botón
          else {
            const inside = panel.current?.contains(document.activeElement);
            if (drawer && (inside || document.activeElement === document.body))
              button.current?.focus({ preventScroll: true });
            setOpen(false);
          }
        }}
        className={`wiki-float bg-wiki-bg! text-wiki-text @container/panel fixed inset-x-0 top-auto bottom-0 w-full overflow-y-auto outline-none max-md:rounded-b-none max-md:pb-[env(safe-area-inset-bottom)] md:w-88 ${
          drawer
            ? "max-md:max-h-[76dvh] md:top-12 md:right-2 md:bottom-2 md:left-auto md:h-auto"
            : "max-h-[85dvh] max-md:backdrop:bg-black/50 md:right-auto"
        }`}
      >
        {open && (
          <div className="touch-form flex flex-col gap-2 p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="min-w-0 truncate text-[15px] font-bold">{title}</p>
              <button
                type="button"
                popoverTarget={id}
                popoverTargetAction="hide"
                aria-label={es.pageHeader.close}
                className="text-wiki-muted hover:text-wiki-text rounded-wiki -my-1 grid size-11 place-items-center md:size-8"
              >
                <XIcon size={16} />
              </button>
            </div>
            {children}
          </div>
        )}
      </div>
    </>
  );
}
