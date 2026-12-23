"use client";

import { useState } from "react";
import { esCombat } from "@/i18n/combat";
import { MAX_NAME } from "@/lib/combat/saved-fights";
import { buttonClass, fieldClass } from "./sim-ui";

/** Ponerle nombre y guardar. `onSave` devuelve el mensaje de error, o null si quedó guardada. */
export function SaveFight({
  label,
  defaultName,
  onSave,
}: {
  label: string;
  defaultName: string;
  onSave: (name: string) => string | null;
}) {
  const t = esCombat.saved;
  const [typed, setTyped] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const name = typed ?? defaultName.slice(0, MAX_NAME);
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        <input
          aria-label={t.nameLabel}
          className={`${fieldClass} min-w-0 flex-1`}
          value={name}
          maxLength={MAX_NAME}
          onChange={(event) => {
            setTyped(event.target.value);
            setMessage(null);
          }}
        />
        <button
          type="button"
          className={buttonClass}
          disabled={name.trim() === ""}
          onClick={() => setMessage(onSave(name.trim()) ?? t.done)}
        >
          {label}
        </button>
      </div>
      <p className="text-wiki-muted text-xs">{t.local}</p>
      {message && (
        <p role="status" className="text-sm">
          {message}
        </p>
      )}
    </div>
  );
}
