"use client";

import { TrashIcon } from "@/components/icons/trash";
import { useState } from "react";
import { settingsInput } from "./parts";
import { es } from "@/i18n/es";

// "Mandar a la papelera" un mundo, una campaña o una partida (FP.3). Se lleva mucho consigo,
// así que antes hay que escribir su nombre (como las páginas grandes, ROLL-03).
export function TrashByName({
  id,
  name,
  warning,
  action,
  look = "icon",
  label = es.trash.toTrash,
}: {
  id: string;
  name: string;
  /** Qué se va con ello ("Se van también sus partidas…"). */
  warning: string;
  action: (formData: FormData) => Promise<void>;
  /** «icon»: solo el tacho, junto al nombre. «button»: con su texto (la zona de peligro). */
  look?: "icon" | "button";
  label?: string;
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
        title={es.trash.toTrash}
        className={
          look === "button"
            ? "btn btn-sm btn-danger self-start"
            : "text-wiki-muted hover:text-wiki-danger hover:bg-wiki-hover rounded-wiki ml-auto grid size-11 shrink-0 place-items-center md:size-8"
        }
      >
        <TrashIcon size={look === "button" ? 14 : 16} /> {look === "button" && label}
      </button>
    );
  }

  return (
    <form
      action={action}
      className="border-wiki-danger rounded-wiki order-last flex basis-full flex-col gap-2 border border-dashed p-3 text-[12.5px]"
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
          className={settingsInput}
        />
      </label>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={!matches} className="btn btn-sm btn-danger">
          <TrashIcon size={12} /> {es.trash.confirm}
        </button>
        <button
          type="button"
          onClick={() => {
            setAsking(false);
            setTyped("");
          }}
          className="btn btn-sm btn-quiet"
        >
          {es.savePoints.cancel}
        </button>
      </div>
    </form>
  );
}
