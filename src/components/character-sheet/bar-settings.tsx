"use client";

import { TrashIcon } from "@/components/icons/trash";
import { useState } from "react";
import { es } from "@/i18n/es";
import { type ResourceDisplay, resourceDisplays } from "@/lib/sheets/definition";
import { BAR_COLORS, type BarColor, barColorOf, barColorVar } from "@/lib/sheets/resource-colors";
import { parseAtLeast, type SheetField } from "@/lib/sheets/variables";
import { Segmented } from "./fold-section";
import type { FieldActions } from "./sheet-field";

// Lo que se cambia de una barra sin entrar a «Editar»: nombre, máximo, color y quitarla. Cómo se ve
// (barra, puntitos…) está a la vista al abrirla, porque también lo cambia quien no puede tocar lo demás.

const box =
  "border-wiki-glass-line bg-wiki-bg/45 focus:border-wiki-focus rounded-wiki h-8 w-full min-w-0 border px-2 text-sm pointer-coarse:h-11";

/** Los colores del tema para elegir uno. */
export function ColorDots({
  value,
  onChange,
}: {
  value: string | undefined;
  onChange: (color: BarColor) => void;
}) {
  const t = es.sheets.bar;
  return (
    <div role="group" aria-label={t.color} className="flex flex-wrap">
      {BAR_COLORS.map((color) => (
        <button
          key={color}
          type="button"
          aria-pressed={value === color}
          aria-label={t.colors[color]}
          title={t.colors[color]}
          onClick={() => onChange(color)}
          className="hover:bg-wiki-hover aria-pressed:border-wiki-text grid size-[27px] place-items-center rounded-full border border-transparent pointer-coarse:size-11"
        >
          <span
            aria-hidden
            className="size-[18px] rounded-full"
            style={{ background: barColorVar(color) }}
          />
        </button>
      ))}
    </div>
  );
}

/** Barra, puntitos, casillas o número. */
export function DisplayPicker({
  value,
  onChange,
}: {
  value: ResourceDisplay;
  onChange: (display: ResourceDisplay) => void;
}) {
  return (
    <Segmented
      small
      label={es.sheets.resourceDisplay}
      value={value}
      options={resourceDisplays.map((option) => ({
        value: option,
        label: es.sheets.displays[option],
      }))}
      onChange={onChange}
    />
  );
}

export function BarSettings({
  field,
  actions,
  onClose,
}: {
  field: SheetField;
  actions: FieldActions;
  onClose: () => void;
}) {
  const t = es.sheets.bar;
  const max = typeof field.value.max === "number" ? field.value.max : null;
  const [label, setLabel] = useState(field.label);
  const [maxText, setMaxText] = useState(max === null ? "" : String(max).replace(".", ","));
  const [color, setColor] = useState<BarColor>(barColorOf(field));
  const parsed = parseAtLeast(maxText, 0);
  const valid = label.trim() !== "" && parsed.ok;
  return (
    <form
      aria-label={t.editNamed(field.label)}
      className="border-wiki-glass-line bg-wiki-bg/35 flex flex-col gap-2 rounded-[10px] border p-2.5 text-xs"
      onSubmit={(event) => {
        event.preventDefault();
        if (!valid || !parsed.ok) return;
        if (color !== barColorOf(field) || label.trim() !== field.label) {
          actions.onConfigure(field.id, label.trim(), { ...field.config, color });
        }
        if (!field.formula && parsed.value !== max) {
          actions.onChange(field.id, { max: parsed.value });
        }
        onClose();
      }}
    >
      <div className="flex gap-2">
        <label className="text-wiki-muted flex min-w-0 flex-1 flex-col gap-1">
          {es.sheets.fieldName}
          <input
            value={label}
            maxLength={120}
            onChange={(event) => setLabel(event.target.value)}
            className={`${box} text-wiki-text`}
          />
        </label>
        {/* Un máximo con fórmula se cambia desde «Editar» */}
        {!field.formula && (
          <label className="text-wiki-muted flex w-[72px] shrink-0 flex-col gap-1">
            {t.max}
            <input
              inputMode="decimal"
              value={maxText}
              aria-invalid={!parsed.ok}
              onChange={(event) => setMaxText(event.target.value)}
              className={`${box} text-wiki-text aria-invalid:border-wiki-danger text-right tabular-nums`}
            />
          </label>
        )}
      </div>
      <ColorDots value={color} onChange={setColor} />
      <div className="flex items-center gap-1.5">
        <button type="submit" disabled={!valid} className="btn btn-sm">
          {es.sheets.save}
        </button>
        <button type="button" onClick={onClose} className="btn btn-sm btn-quiet">
          {es.sheets.cancel}
        </button>
        <button
          type="button"
          aria-label={es.sheets.remove(field.label)}
          title={es.sheets.remove(field.label)}
          onClick={() => {
            if (window.confirm(t.removeConfirm(field.label))) actions.onDelete(field.id);
          }}
          className="btn btn-sm btn-danger ml-auto"
        >
          <TrashIcon size={15} aria-hidden />
        </button>
      </div>
    </form>
  );
}
