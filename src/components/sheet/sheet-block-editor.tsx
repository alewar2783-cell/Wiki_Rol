"use client";

import { PlusIcon } from "@/components/icons/plus";
import { SlidersHorizontalIcon } from "@/components/icons/sliders-horizontal";
import { XIcon } from "@/components/icons/x";
import { type ReactNode, useState } from "react";
import type { VariableResult } from "@/engines/formula/variables";
import { variableKey } from "@/engines/formula/parse";
import { es } from "@/i18n/es";
import { progressColors } from "@/lib/blocks/schema";
import {
  counterOf,
  formulaOf,
  formulaResult,
  progressMax,
  progressOf,
  type SheetBlockType,
  statusItemsOf,
  uniqueKey,
} from "@/lib/sheet/sheet";
import { CounterBlock, FormulaBlock, ProgressBlock, StatusListBlock } from "./sheet-blocks";

// Un bloque de ficha en el editor del GM (F5.2): el bloque se usa como en la mesa (− / +, clic en
// la barra, marcar casillas) y la rueda abre sus ajustes (nombre, variable, límites, fórmula…).

type Content = Record<string, unknown>;
/** "typing": se está escribiendo en un ajuste (se agrupa para deshacer); "value": un clic. */
export type SheetChange = (patch: Content, kind: "typing" | "value") => void;

/** Lo que se escribe en el campo "Variable": minúsculas, sin tildes y con _ (sin recortar aún). */
const typedKey = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .slice(0, 40);

const numberOrNull = (text: string) => {
  const value = Number(text.replace(",", "."));
  return text.trim() === "" || !Number.isFinite(value) ? null : value;
};

export function SheetBlockEditor({
  type,
  content,
  variables,
  takenKeys,
  onChange,
}: {
  type: SheetBlockType;
  content: Content;
  variables: Record<string, VariableResult>;
  /** Variables que ya hay en la página (para proponer claves nuevas que no se repitan). */
  takenKeys: readonly string[];
  onChange: SheetChange;
}) {
  const [open, setOpen] = useState(false);

  /** Al cambiar el nombre, la variable lo sigue mientras no se haya cambiado a mano. */
  const renamed = (label: string, key: string): Content =>
    key === variableKey(String(content.label ?? ""))
      ? { label, key: variableKey(label) }
      : { label };

  let block: ReactNode;
  let settings: ReactNode;
  switch (type) {
    case "counter": {
      const counter = counterOf(content);
      block = <CounterBlock counter={counter} onChange={(value) => onChange({ value }, "value")} />;
      settings = (
        <>
          <TextField
            label={es.sheet.label}
            value={counter.label}
            onChange={(label) => onChange(renamed(label, counter.key), "typing")}
          />
          <KeyField value={counter.key} onChange={(key) => onChange({ key }, "typing")} />
          <NumberField
            label={es.sheet.min}
            value={counter.min}
            onChange={(min) => onChange({ min }, "typing")}
          />
          <NumberField
            label={es.sheet.max}
            value={counter.max}
            onChange={(max) => onChange({ max }, "typing")}
          />
          <NumberField
            label={es.sheet.step}
            value={counter.step}
            onChange={(step) => onChange({ step: step && step > 0 ? step : 1 }, "typing")}
          />
        </>
      );
      break;
    }
    case "progress": {
      const progress = progressOf(content);
      block = (
        <ProgressBlock
          progress={progress}
          max={progressMax(progress, variables)}
          onChange={(value) => onChange({ value }, "value")}
        />
      );
      settings = (
        <>
          <TextField
            label={es.sheet.label}
            value={progress.label}
            onChange={(label) => onChange(renamed(label, progress.key), "typing")}
          />
          <KeyField value={progress.key} onChange={(key) => onChange({ key }, "typing")} />
          <NumberField
            label={es.sheet.max}
            value={progress.max}
            onChange={(max) => onChange({ max: max ?? 0 }, "typing")}
          />
          <label className="flex flex-col gap-1 text-xs">
            {es.sheet.color}
            <select
              value={progress.color}
              onChange={(event) => onChange({ color: event.target.value }, "value")}
              className="border-wiki-border bg-wiki-bg rounded-wiki border px-2 py-1 text-sm"
            >
              {progressColors.map((color) => (
                <option key={color} value={color}>
                  {es.sheet.colors[color]}
                </option>
              ))}
            </select>
          </label>
          <TextField
            label={es.sheet.maxFormula}
            hint={es.sheet.maxFormulaHint}
            value={progress.maxFormula}
            mono
            wide
            onChange={(max_formula) => onChange({ max_formula }, "typing")}
          />
        </>
      );
      break;
    }
    case "status_list": {
      const items = statusItemsOf(content);
      const setItems = (next: typeof items, kind: "typing" | "value") =>
        onChange({ items: next }, kind);
      block = (
        <StatusListBlock
          items={items}
          onToggle={(index) =>
            setItems(
              items.map((item, i) => (i === index ? { ...item, on: !item.on } : item)),
              "value",
            )
          }
        />
      );
      settings = (
        <div className="flex flex-col gap-2 pane-sm:col-span-2">
          {items.map((item, index) => (
            <div key={index} className="flex flex-wrap items-end gap-2">
              <TextField
                label={es.sheet.label}
                value={item.label}
                onChange={(label) =>
                  setItems(
                    items.map((current, i) =>
                      i === index
                        ? {
                            ...current,
                            label,
                            key:
                              current.key === variableKey(current.label)
                                ? variableKey(label)
                                : current.key,
                          }
                        : current,
                    ),
                    "typing",
                  )
                }
              />
              <KeyField
                value={item.key}
                onChange={(key) =>
                  setItems(
                    items.map((current, i) => (i === index ? { ...current, key } : current)),
                    "typing",
                  )
                }
              />
              <button
                type="button"
                aria-label={es.sheet.removeItem(item.label)}
                onClick={() =>
                  setItems(
                    items.filter((_, i) => i !== index),
                    "value",
                  )
                }
                className="text-wiki-muted hover:text-wiki-danger mb-1.5"
              >
                <XIcon size={16} />
              </button>
            </div>
          ))}
          <button
            type="button"
            disabled={items.length >= 30}
            onClick={() =>
              setItems(
                [
                  ...items,
                  {
                    key: uniqueKey(es.sheet.newItem, [...takenKeys]),
                    label: es.sheet.newItem,
                    on: false,
                  },
                ],
                "value",
              )
            }
            className="text-wiki-link flex items-center gap-1 self-start text-sm hover:underline"
          >
            <PlusIcon size={14} /> {es.sheet.addItem}
          </button>
        </div>
      );
      break;
    }
    case "formula": {
      const formula = formulaOf(content);
      block = (
        <FormulaBlock
          label={formula.label}
          variable={formula.key}
          result={formulaResult(formula, variables)}
        />
      );
      settings = (
        <>
          <TextField
            label={es.sheet.label}
            value={formula.label}
            onChange={(label) => onChange({ label }, "typing")}
          />
          <KeyField value={formula.key} onChange={(key) => onChange({ key }, "typing")} />
          <TextField
            label={es.sheet.expression}
            hint={es.sheet.expressionHint}
            value={formula.expression}
            mono
            wide
            onChange={(expression) => onChange({ expression }, "typing")}
          />
        </>
      );
      break;
    }
  }

  return (
    <div className="group/sheet relative flex flex-col gap-2">
      <div className="flex items-start gap-1">
        <div className="min-w-0 flex-1">{block}</div>
        <button
          type="button"
          aria-label={es.sheet.settings}
          aria-expanded={open}
          onClick={() => setOpen((current) => !current)}
          className={`text-wiki-muted hover:text-wiki-text mt-2.5 ${open ? "text-wiki-accent" : ""}`}
        >
          <SlidersHorizontalIcon size={16} />
        </button>
      </div>
      {open && (
        <div className="border-wiki-border rounded-wiki grid gap-3 border border-dashed p-3 pane-sm:grid-cols-2">
          {settings}
        </div>
      )}
    </div>
  );
}

const inputClass =
  "border-wiki-border bg-wiki-bg rounded-wiki border px-2 py-1 text-sm text-wiki-text";

function TextField({
  label,
  value,
  onChange,
  hint,
  mono = false,
  wide = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  mono?: boolean;
  wide?: boolean;
}) {
  return (
    <label className={`flex flex-col gap-1 text-xs ${wide ? "pane-sm:col-span-2" : ""}`}>
      {label}
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={`${inputClass} ${mono ? "font-mono" : ""}`}
        spellCheck={!mono}
      />
      {hint && <span className="text-wiki-muted">{hint}</span>}
    </label>
  );
}

function KeyField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <label className="flex flex-col gap-1 text-xs">
      {es.sheet.key}
      <span className="flex items-center gap-1">
        <span className="text-wiki-muted font-mono">@</span>
        <input
          value={value}
          onChange={(event) => onChange(typedKey(event.target.value))}
          onBlur={(event) => {
            const key = variableKey(event.target.value);
            if (key !== event.target.value) onChange(key);
          }}
          className={`${inputClass} w-full font-mono`}
          spellCheck={false}
          placeholder={es.sheet.keyPlaceholder}
        />
      </span>
    </label>
  );
}

function NumberField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
}) {
  // Se guarda lo escrito tal cual mientras se escribe ("-", "1,") y se manda solo si es un número
  const [text, setText] = useState(value === null ? "" : String(value));
  return (
    <label className="flex flex-col gap-1 text-xs">
      {label}
      <input
        inputMode="decimal"
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          const number = numberOrNull(event.target.value);
          if (number !== null || event.target.value.trim() === "") onChange(number);
        }}
        className={inputClass}
      />
    </label>
  );
}
