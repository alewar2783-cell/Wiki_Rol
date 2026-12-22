"use client";

import { type ReactNode, useId, useState } from "react";
import { CaretDownIcon } from "@/components/icons/caret-down";
import { es } from "@/i18n/es";
import { settingsRow } from "./parts";

const t = es.settings.popup;

/** Una fila con «Editar»: lo que se edita aparece debajo recién al pedirlo (mockup v3: cada fila se lee de un vistazo). */
export function EditRow({
  name,
  head,
  actions,
  children,
}: {
  /** De qué es la fila: «Editar» se anuncia con su nombre. */
  name: string;
  /** Lo que se ve siempre (`RowText`, armado en el servidor o acá). */
  head: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className={settingsRow}>
      <div className="flex min-h-[52px] flex-wrap items-center gap-x-3 gap-y-2 px-3.5 py-2">
        {head}
        <span className="ml-auto flex items-center gap-2">
          {actions}
          <button
            type="button"
            aria-expanded={open}
            aria-controls={id}
            aria-label={open ? t.closeNamed(name) : t.editNamed(name)}
            onClick={() => setOpen(!open)}
            className="btn btn-sm"
          >
            {open ? t.closeEdit : t.edit}
          </button>
        </span>
      </div>
      <div
        id={id}
        hidden={!open}
        className="border-wiki-line flex-col gap-3 border-t px-3.5 py-3 [&:not([hidden])]:flex"
      >
        {children}
      </div>
    </div>
  );
}

/** Un renglón que se abre tocando su texto (una partida, un personaje); las acciones quedan al lado, siempre a mano. */
export function OpenRow({
  head,
  actions,
  below,
  children,
  className = "",
}: {
  head: ReactNode;
  actions?: ReactNode;
  /** Lo que se ve debajo solo mientras está cerrado. */
  below?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className={className}>
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen(!open)}
          className="hover:bg-wiki-hover rounded-wiki -mx-1.5 flex min-h-11 min-w-[min(12rem,100%)] flex-1 items-center gap-2 px-1.5 py-1 text-left md:min-h-9"
        >
          {head}
          <CaretDownIcon
            size={15}
            className={`text-wiki-muted shrink-0 transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
          />
        </button>
        {actions && <span className="ml-auto flex flex-wrap items-center gap-2">{actions}</span>}
      </div>
      {!open && below}
      <div id={id} hidden={!open} className="mt-2 flex-col gap-3 [&:not([hidden])]:flex">
        {children}
      </div>
    </div>
  );
}
