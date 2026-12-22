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
import { parseFormula } from "@/engines/formula/parse";
import { parseNumberInput } from "@/lib/sheets/variables";

// Quien edita la ficha agrega un dato propio al final de un módulo: el nombre y el valor alcanzan. El
// tipo se deduce de lo que se escribió, y se puede elegir otro (una casilla, una barra…).

type Added = { kind: PlayerFieldKind; value?: Record<string, unknown> };

/** Qué campo sale de lo escrito: «170» es un número, «1d8 + 2» un dado y «1,70 m» un texto. */
export function factFrom(chosen: PlayerFieldKind | "auto", text: string): Added {
  const clean = text.trim();
  const parsed = parseNumberInput(clean);
  const number = parsed.ok ? parsed.value : null;
  const kind =
    chosen !== "auto"
      ? chosen
      : clean === "" || number !== null
        ? "number"
        : /^\d*d\d+/i.test(clean) && parseFormula(clean, { dice: true }).ok
          ? "dice"
          : "text";
  if (clean === "") return { kind };
  if (kind === "text") return { kind, value: { text: clean } };
  if (kind === "dice") return { kind, value: { notation: clean } };
  if (number === null) return { kind };
  if (kind === "number") return { kind, value: { number } };
  if (kind === "resource") return { kind, value: { current: number, max: number } };
  return { kind };
}

/** Los tipos que arrancan con un valor escrito. */
const WITH_VALUE = new Set(["auto", "number", "dice", "text", "resource"]);

export function AddFieldForm({
  moduleLabel,
  onAdd,
  bars = [],
}: {
  moduleLabel: string;
  onAdd: (
    label: string,
    kind: PlayerFieldKind,
    display: ResourceDisplay | null,
    value?: Record<string, unknown>,
  ) => void;
  /** Las barras del mundo que este módulo todavía no tiene: se suman con un clic. */
  bars?: string[];
}) {
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState("");
  const [kind, setKind] = useState<PlayerFieldKind | "auto">("auto");
  const [value, setValue] = useState("");
  const [display, setDisplay] = useState<ResourceDisplay>("bar");
  const field =
    "border-wiki-glass-line bg-wiki-bg/45 rounded-wiki h-8 min-w-0 border px-2 text-sm pointer-coarse:h-11";
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={es.sheets.addFactTo(moduleLabel)}
        className="btn btn-sm btn-ghost self-start"
      >
        <PlusIcon size={12} aria-hidden /> {es.sheets.addFact}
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
          const added = factFrom(kind, value);
          onAdd(label.trim(), added.kind, added.kind === "resource" ? display : null, added.value);
          setLabel("");
          setValue("");
          setKind("auto");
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
        {WITH_VALUE.has(kind) && (
          <input
            aria-label={es.sheets.factValue}
            placeholder={es.sheets.factValue}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            className={field}
          />
        )}
        <select
          aria-label={es.sheets.fieldKind}
          value={kind}
          onChange={(event) => setKind(event.target.value as PlayerFieldKind | "auto")}
          className={field}
        >
          <option value="auto">{es.sheets.autoKind}</option>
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
