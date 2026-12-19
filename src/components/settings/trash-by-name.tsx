"use client";

import { TrashIcon } from "@/components/icons/trash";
import { useState } from "react";
import { es } from "@/i18n/es";

// "Mandar a la papelera" un mundo, una campaña o una partida (FP.3). Se lleva mucho consigo,
// así que antes hay que escribir su nombre (como las páginas grandes, ROLL-03).
export function TrashByName({
  id,
  name,
  warning,
  action,
}: {
  id: string;
  name: string;
  /** Qué se va con ello ("Se van también sus partidas…"). */
  warning: string;
  action: (formData: FormData) => Promise<void>;
}) {
  const [asking, setAsking] = useState(false);
  const [typed, setTyped] = useState("");
  const matches = typed.trim() === name.trim();

  if (!asking) {
    return (
      <button
        type="button"
        onClick={() => setAsking(true)}
        aria-label={`${es.trash.toTrash}: ${name}`}
        className="text-wiki-danger flex shrink-0 items-center gap-1 text-xs hover:underline"
      >
        <TrashIcon size={12} /> {es.trash.toTrash}
      </button>
    );
  }

  return (
    <form
      action={action}
      className="border-wiki-danger rounded-wiki flex basis-full flex-col gap-2 border border-dashed p-3 text-xs"
    >
      <input type="hidden" name="id" value={id} />
      <p className="text-wiki-muted">{warning}</p>
      <label className="flex flex-col gap-1">
        <span>{es.trash.typeName(name)}</span>
        <input
          autoFocus
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          aria-label={es.trash.typeNameLabel}
          className="border-wiki-border bg-wiki-bg rounded-wiki border px-2 py-1 text-sm"
        />
      </label>
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={!matches}
          className="text-wiki-danger flex items-center gap-1 font-bold hover:underline disabled:opacity-40 disabled:hover:no-underline"
        >
          <TrashIcon size={12} /> {es.trash.confirm}
        </button>
        <button
          type="button"
          onClick={() => {
            setAsking(false);
            setTyped("");
          }}
          className="text-wiki-muted hover:text-wiki-text"
        >
          {es.savePoints.cancel}
        </button>
      </div>
    </form>
  );
}
