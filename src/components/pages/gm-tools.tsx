"use client";

import { type ReactNode, useEffect, useRef } from "react";
import { CaretRightIcon } from "@/components/icons/caret-right";
import { SlidersHorizontalIcon } from "@/components/icons/sliders-horizontal";
import { es } from "@/i18n/es";

// Las herramientas del GM al pie de una página: siempre arrancan cerradas. Abiertas, dos columnas (una sola si el panel es
// angosto). Lo de todos los días (visibilidad, ícono, imagen, renombrar, mover, borrar) está en la cabecera.
export function GmTools({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDetailsElement>(null);
  // Next guarda las páginas visitadas ocultas: al irse se cierra, así al volver no aparece abierto
  useEffect(() => {
    const element = box.current;
    return () => {
      if (element) element.open = false;
    };
  }, []);
  return (
    <details ref={box} className="wiki-glass group/gm touch-form">
      <summary className="hover:bg-wiki-hover flex min-h-11 cursor-pointer list-none items-center gap-2.5 rounded-[inherit] px-4 [&::-webkit-details-marker]:hidden">
        <SlidersHorizontalIcon size={18} className="text-wiki-muted shrink-0" />
        <h2 className="text-[15px] font-bold whitespace-nowrap">{es.pages.gmTools}</h2>
        <span className="text-wiki-muted hidden min-w-0 truncate text-xs pane-md:block">
          {es.pageHeader.gmToolsHint}
        </span>
        <CaretRightIcon
          size={16}
          className="text-wiki-muted ml-auto shrink-0 group-open/gm:rotate-90"
        />
      </summary>
      <div className="border-wiki-line grid grid-cols-1 items-start gap-x-8 gap-y-6 border-t p-4 pane-md:grid-cols-2">
        {children}
      </div>
    </details>
  );
}

/** Una de las dos columnas. */
export function GmToolsColumn({ children }: { children: ReactNode }) {
  return <div className="flex min-w-0 flex-col gap-6">{children}</div>;
}

export function GmToolsGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="t-label border-wiki-line border-b pb-1.5">{title}</h3>
      {children}
    </section>
  );
}
