"use client";

import { ImageIcon } from "@/components/icons/image";
import { useGoToGroup } from "@/components/panels/settings-popup";
import { es } from "@/i18n/es";

const t = es.settings.popup;

// La imagen del mundo a la izquierda de Nombre y Descripción (mockup aprobado). Es el fondo del tema del mundo: se cambia
// en Aspecto, donde está el editor del fondo, así que el botón lleva ahí.
export function WorldImage({ src, name }: { src: string | null; name: string }) {
  const goTo = useGoToGroup();
  return (
    <div className="flex shrink-0 flex-col items-start gap-2">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- imagen propia del mundo, ya en miniatura
        <img
          src={src}
          alt=""
          className="border-wiki-glass-line size-[6.5rem] rounded-[min(14px,var(--wiki-radius-panel))] border object-cover"
        />
      ) : (
        <span
          aria-hidden
          className="bg-wiki-selected text-wiki-muted font-display grid size-[6.5rem] rounded-[min(14px,var(--wiki-radius-panel))] place-items-center text-4xl font-bold uppercase"
        >
          {name.slice(0, 1)}
        </span>
      )}
      <button type="button" onClick={() => goTo("aspecto", "editar")} className="btn btn-sm">
        <ImageIcon size={15} />
        {src ? t.changeImage : t.addImage}
      </button>
    </div>
  );
}
