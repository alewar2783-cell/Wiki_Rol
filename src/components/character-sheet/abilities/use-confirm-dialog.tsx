"use client";

import { es } from "@/i18n/es";

/** «Quedaría en −45/100. ¿Usar igual?»: la base avisa y la persona decide. */
export function UseConfirmDialog({
  message,
  onConfirm,
  onCancel,
}: {
  message: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  // Los `bg-black/50` de las capas que oscurecen la pantalla detrás de un diálogo (este, los de efectos, catálogo,
  // búsqueda y el cajón móvil) se quedan fijos a propósito: son un velo, no una superficie, y deben oscurecer igual con
  // cualquier tema (F7).
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 p-3 md:items-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={es.abilities.confirmTitle}
        className="border-wiki-border bg-wiki-canvas rounded-wiki flex w-full max-w-sm flex-col gap-3 border p-4 shadow-2xl"
      >
        <p className="text-sm">
          {message} {es.abilities.useAnyway}
        </p>
        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="text-wiki-muted text-sm hover:underline"
          >
            {es.abilities.cancel}
          </button>
          <button
            type="button"
            autoFocus
            onClick={onConfirm}
            className="bg-wiki-accent text-wiki-bg rounded-wiki px-3 py-1 text-sm font-semibold"
          >
            {es.abilities.use}
          </button>
        </div>
      </div>
    </div>
  );
}
