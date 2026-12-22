"use client";

import { TrashIcon } from "@/components/icons/trash";
import { useState } from "react";
import { es } from "@/i18n/es";
import { trashPage } from "@/server/actions/pages";

// "Mandar a la papelera". Si la página es grande o tiene subpáginas, antes hay que escribir
// su nombre (ROLL-03): así no se borra sin querer algo en lo que se trabajó mucho.
export function TrashPageButton({
  pageId,
  worldSlug,
  title,
  protect,
  stay = false,
  onCancel,
}: {
  pageId: string;
  worldSlug: string;
  title: string;
  protect: boolean;
  /** Desde el árbol: quien borra otra página sigue donde estaba. */
  stay?: boolean;
  /** Abierto desde el menú del árbol: ya se está preguntando. */
  onCancel?: () => void;
}) {
  const [asking, setAsking] = useState(onCancel !== undefined && protect);
  const [typed, setTyped] = useState("");
  const matches = typed.trim() === title.trim();

  const button = (
    <button
      type="submit"
      disabled={asking && !matches}
      className="text-wiki-danger flex items-center gap-1 text-xs hover:underline disabled:opacity-40 disabled:hover:no-underline"
    >
      <TrashIcon size={12} /> {es.pages.trash}
    </button>
  );

  if (protect && !asking) {
    return (
      <button
        type="button"
        onClick={() => setAsking(true)}
        className="text-wiki-danger flex items-center gap-1 text-xs hover:underline"
      >
        <TrashIcon size={12} /> {es.pages.trash}
      </button>
    );
  }

  return (
    <form action={trashPage} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="pageId" value={pageId} />
      <input type="hidden" name="worldSlug" value={worldSlug} />
      {stay && <input type="hidden" name="stay" value="1" />}
      {asking && (
        <label className="flex flex-col gap-1 text-xs">
          <span className="text-wiki-muted">{es.pages.trashProtected(title)}</span>
          <input
            autoFocus
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            aria-label={es.pages.trashTypeName}
            className="border-wiki-border bg-wiki-bg rounded-wiki border px-2 py-1 text-sm"
          />
        </label>
      )}
      {button}
      {(asking || onCancel) && (
        <button
          type="button"
          onClick={() => {
            setAsking(false);
            setTyped("");
            onCancel?.();
          }}
          className="text-wiki-muted hover:text-wiki-text text-xs"
        >
          {es.savePoints.cancel}
        </button>
      )}
    </form>
  );
}
