"use client";

import { CaretRightIcon } from "@/components/icons/caret-right";
import { PlusIcon } from "@/components/icons/plus";
import { useState } from "react";
import { es } from "@/i18n/es";
import { missingBars } from "@/lib/sheets/bar-catalog";
import type { ResourceDisplay } from "@/lib/sheets/definition";
import { type BarColor, barColorOf, barColorVar } from "@/lib/sheets/resource-colors";
import { MAX_SLOT_LEVELS, slotBars } from "@/lib/sheets/slot-levels";
import { uniqueKey } from "@/lib/sheet/sheet";
import { parseAtLeast } from "@/lib/sheets/variables";
import { ColorDots, DisplayPicker } from "./bar-settings";
import { SheetDialog } from "./sheet-dialog";

export type NewBar = {
  label: string;
  max: number;
  display: ResourceDisplay;
  color?: BarColor;
  /** El nivel de un «espacio por nivel»: se dibuja en una sola fila. */
  level?: number;
};

const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
const box =
  "border-wiki-glass-line bg-wiki-bg/45 focus:border-wiki-focus rounded-wiki h-9 w-full min-w-0 border px-2.5 text-sm pointer-coarse:h-11";

/**
 * «Agregar recurso»: primero la forma; después, una de las barras del mundo con un toque, una nueva con
 * su máximo y color, o varios «espacios por nivel» de una vez.
 */
export function AddBar({
  catalog,
  present,
  onAdd,
  onAddMany,
}: {
  /** Las barras del mundo. */
  catalog: string[];
  /** Los nombres de las que la ficha ya tiene. */
  present: string[];
  onAdd: (bar: NewBar) => void;
  /** Varias de una vez, en orden (los espacios por nivel). */
  onAddMany: (bars: NewBar[]) => void;
}) {
  const t = es.sheets.bar;
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col gap-1">
      <button type="button" onClick={() => setOpen(true)} className="btn btn-sm w-full">
        <PlusIcon size={14} aria-hidden /> {t.add}
      </button>
      <p className="text-wiki-muted text-xs">{t.hint}</p>
      {open && (
        <SheetDialog title={t.add} onClose={() => setOpen(false)}>
          <AddBarForm
            catalog={catalog}
            present={present}
            onAdd={(bar) => {
              onAdd(bar);
              setOpen(false);
            }}
            onAddMany={(bars) => {
              onAddMany(bars);
              setOpen(false);
            }}
          />
        </SheetDialog>
      )}
    </div>
  );
}

function AddBarForm({
  catalog,
  present,
  onAdd,
  onAddMany,
}: {
  catalog: string[];
  present: string[];
  onAdd: (bar: NewBar) => void;
  onAddMany: (bars: NewBar[]) => void;
}) {
  const t = es.sheets.bar;
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [maxText, setMaxText] = useState("10");
  const [display, setDisplay] = useState<ResourceDisplay>("bar");
  const [color, setColor] = useState<BarColor>("accent");
  const missing = new Set(missingBars(catalog, present));
  const shown = catalog.filter((bar) => plain(bar).includes(plain(query.trim())));
  const max = parseAtLeast(maxText, 1);
  const valid = name.trim() !== "" && max.ok && max.value !== null;
  return (
    <>
      <DisplayPicker value={display} onChange={setDisplay} />
      <input
        type="search"
        autoFocus
        aria-label={t.search}
        placeholder={t.search}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        className={box}
      />
      {shown.length === 0 ? (
        <p className="text-wiki-muted text-sm">{t.noMatch}</p>
      ) : (
        <ul className="flex max-h-64 flex-col overflow-y-auto">
          {shown.map((bar) => (
            <li key={bar}>
              <button
                type="button"
                disabled={!missing.has(bar)}
                aria-label={es.sheets.bars.addBar(bar)}
                onClick={() => onAdd({ label: bar, max: 10, display })}
                className="hover:bg-wiki-hover rounded-wiki flex min-h-11 w-full items-center gap-3 px-2 text-left text-sm disabled:opacity-55"
              >
                <span
                  aria-hidden
                  className="size-5 shrink-0 rounded-full"
                  style={{
                    background: barColorVar(barColorOf({ key: uniqueKey(bar, []), config: {} })),
                  }}
                />
                <span className="min-w-0 flex-1 truncate font-bold">{bar}</span>
                {missing.has(bar) ? (
                  <PlusIcon size={16} aria-hidden />
                ) : (
                  <span className="text-wiki-muted text-xs">{t.already}</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
      <section className="border-wiki-glass-line rounded-wiki border">
        <button
          type="button"
          aria-expanded={creating}
          onClick={() => {
            if (!creating && !name) setName(query.trim());
            setCreating(!creating);
          }}
          className="flex min-h-11 w-full items-center gap-2 px-3 text-left text-sm font-bold"
        >
          <PlusIcon size={15} aria-hidden /> {t.create}
          <CaretRightIcon
            size={15}
            aria-hidden
            className={`text-wiki-muted ml-auto transition-transform motion-reduce:transition-none ${creating ? "rotate-90" : ""}`}
          />
        </button>
        {creating && (
          <form
            className="flex flex-col gap-3 px-3 pb-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (!valid || !max.ok || max.value === null) return;
              onAdd({ label: name.trim(), max: max.value, display, color });
            }}
          >
            <div className="flex gap-2">
              <label className="text-wiki-muted flex min-w-0 flex-1 flex-col gap-1 text-xs">
                {es.sheets.fieldName}
                <input
                  value={name}
                  maxLength={120}
                  onChange={(event) => setName(event.target.value)}
                  className={`${box} text-wiki-text`}
                />
              </label>
              <label className="text-wiki-muted flex w-24 shrink-0 flex-col gap-1 text-xs">
                {t.max}
                <input
                  inputMode="decimal"
                  value={maxText}
                  aria-invalid={!max.ok || max.value === null}
                  onChange={(event) => setMaxText(event.target.value)}
                  className={`${box} text-wiki-text aria-invalid:border-wiki-danger text-right tabular-nums`}
                />
              </label>
            </div>
            <ColorDots value={color} onChange={setColor} />
            <button
              type="submit"
              disabled={!valid}
              className="btn btn-sm btn-primary self-start pointer-coarse:h-11"
            >
              {t.createAndAdd}
            </button>
          </form>
        )}
      </section>
      <SlotLevels
        display={display}
        // En barra no se leen como espacios: al abrirlo pasa a puntitos, a la vista arriba
        onOpen={() => display === "bar" && setDisplay("pips")}
        onAdd={onAddMany}
      />
    </>
  );
}

function SlotLevels({
  display,
  onOpen,
  onAdd,
}: {
  display: ResourceDisplay;
  onOpen: () => void;
  onAdd: (bars: NewBar[]) => void;
}) {
  const t = es.sheets.bar;
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [counts, setCounts] = useState(["4", "3", "2"]);
  const bars = slotBars(name, counts, display, t.levelName);
  return (
    <section className="border-wiki-glass-line rounded-wiki border">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          if (!open) onOpen();
          setOpen(!open);
        }}
        className="flex min-h-11 w-full items-center gap-2 px-3 text-left text-sm font-bold"
      >
        <PlusIcon size={15} aria-hidden /> {t.levels}
        <CaretRightIcon
          size={15}
          aria-hidden
          className={`text-wiki-muted ml-auto transition-transform motion-reduce:transition-none ${open ? "rotate-90" : ""}`}
        />
      </button>
      {open && (
        <form
          className="flex flex-col gap-2 px-3 pb-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (bars) onAdd(bars);
          }}
        >
          <label className="text-wiki-muted flex flex-col gap-1 text-xs">
            {t.levelsName}
            <input
              value={name}
              maxLength={100}
              onChange={(event) => setName(event.target.value)}
              className={`${box} text-wiki-text`}
            />
          </label>
          {counts.map((count, index) => (
            <label key={index} className="flex items-center justify-between gap-2 text-sm">
              {t.level(index + 1)}
              <input
                inputMode="numeric"
                value={count}
                aria-label={t.levelCount(index + 1)}
                onChange={(event) =>
                  setCounts(counts.map((one, at) => (at === index ? event.target.value : one)))
                }
                className={`${box} w-20 text-right tabular-nums`}
              />
            </label>
          ))}
          <div className="flex flex-wrap gap-1.5">
            {counts.length < MAX_SLOT_LEVELS && (
              <button
                type="button"
                onClick={() => setCounts([...counts, "1"])}
                className="btn btn-sm pointer-coarse:h-11"
              >
                {t.addLevel}
              </button>
            )}
            <button
              type="submit"
              disabled={!bars}
              className="btn btn-sm btn-primary pointer-coarse:h-11"
            >
              {t.addLevels}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
