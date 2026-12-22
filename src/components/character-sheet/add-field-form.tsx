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
  bars = [],
}: {
  moduleLabel: string;
  onAdd: (label: string, kind: PlayerFieldKind, display: ResourceDisplay | null) => void;
  /** Las barras del mundo que este módulo todavía no tiene: se suman con un clic. */
  bars?: string[];
}) {
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState("");
  const [kind, setKind] = useState<PlayerFieldKind>("number");
  const [display, setDisplay] = useState<ResourceDisplay>("bar");
  const field =
    "border-wiki-glass-line bg-wiki-bg/45 rounded-wiki h-8 min-w-0 border px-2 text-sm pointer-coarse:h-11";
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="btn btn-sm btn-ghost self-start"
      >
        <PlusIcon size={12} aria-hidden /> {es.sheets.addField(moduleLabel)}
      </button>
    );
  }
  const fromWorld = bars.length > 0 && (
    <div className="flex flex-wrap items-center gap-1">
      <span className="text-wiki-muted text-xs">{es.sheets.bars.fromWorld}</span>
      {bars.map((bar) => (
        <button
          key={bar}
          type="button"
          aria-label={es.sheets.bars.addBar(bar)}
          onClick={() => {
            onAdd(bar, "resource", "bar");
            setOpen(false);
          }}
          className="border-wiki-border hover:bg-wiki-hover rounded-wiki inline-flex items-center gap-1 border px-2 py-0.5 text-xs"
        >
          <PlusIcon size={10} aria-hidden /> {bar}
        </button>
      ))}
    </div>
  );
  return (
    <div className="flex flex-col gap-1.5">
      {fromWorld}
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
        <button type="submit" className="btn btn-sm">
          {es.sheets.add}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="btn btn-sm btn-quiet">
          {es.sheets.cancel}
        </button>
      </form>
    </div>
  );
}
