"use client";

import { PlusIcon } from "@/components/icons/plus";
import { useState } from "react";
import { es } from "@/i18n/es";
import {
  type ResourceDisplay,
  resourceDisplays,
  type PlayerFieldKind,
  playerFieldKinds,
} from "@/lib/sheets/definition";

// El jugador (o el GM) agrega un campo propio al final de un módulo.

export function AddFieldForm({
  moduleLabel,
  onAdd,
}: {
  moduleLabel: string;
  onAdd: (label: string, kind: PlayerFieldKind, display: ResourceDisplay | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState("");
  const [kind, setKind] = useState<PlayerFieldKind>("number");
  const [display, setDisplay] = useState<ResourceDisplay>("bar");
  const field = "border-wiki-border bg-wiki-bg rounded-wiki min-w-0 border px-1.5 py-0.5 text-sm";
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-wiki-link flex items-center gap-1 self-start text-xs hover:underline"
      >
        <PlusIcon size={12} aria-hidden /> {es.sheets.addField(moduleLabel)}
      </button>
    );
  }
  return (
    <form
      className="flex flex-wrap items-center gap-1"
      onSubmit={(event) => {
        event.preventDefault();
        if (!label.trim()) return;
        onAdd(label, kind, kind === "resource" ? display : null);
        setLabel("");
        setOpen(false);
      }}
    >
      <input
        autoFocus
        aria-label={es.sheets.fieldName}
        placeholder={es.sheets.fieldName}
        value={label}
        onChange={(event) => setLabel(event.target.value)}
        className={field}
      />
      <select
        aria-label={es.sheets.fieldKind}
        value={kind}
        onChange={(event) => setKind(event.target.value as PlayerFieldKind)}
        className={field}
      >
        {playerFieldKinds.map((option) => (
          <option key={option} value={option}>
            {es.sheets.kinds[option]}
          </option>
        ))}
      </select>
      {kind === "resource" && (
        <select
          aria-label={es.sheets.resourceDisplay}
          value={display}
          onChange={(event) => setDisplay(event.target.value as ResourceDisplay)}
          className={field}
        >
          {resourceDisplays.map((option) => (
            <option key={option} value={option}>
              {es.sheets.displays[option]}
            </option>
          ))}
        </select>
      )}
      <button type="submit" className="text-wiki-link text-sm hover:underline">
        {es.sheets.add}
      </button>
      <button
        type="button"
        onClick={() => setOpen(false)}
        className="text-wiki-muted text-sm hover:underline"
      >
        {es.sheets.cancel}
      </button>
    </form>
  );
}
