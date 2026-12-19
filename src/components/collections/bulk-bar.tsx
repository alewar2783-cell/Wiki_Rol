"use client";

import { EyeIcon } from "@/components/icons/eye";
import { LockSimpleIcon } from "@/components/icons/lock-simple";
import { XIcon } from "@/components/icons/x";
import { useState } from "react";
import { DateInput } from "@/components/calendar/date-input";
import { MultiSelectEditor, RelationEditor } from "@/components/infobox/value-editors";
import { es } from "@/i18n/es";
import { canApplyBulk, type Column } from "@/lib/collections/table";
import { propertyValueSchemas } from "@/lib/infobox/schema";
import { setCellValues } from "@/server/actions/collections";
import type { FormState } from "@/server/actions/worlds";

const inputClass = "border-wiki-border bg-wiki-bg rounded-wiki min-w-0 border px-2 py-1 text-sm";

// Edición masiva (DB-07): con varias filas marcadas, el GM pone el mismo valor en una columna,
// o las revela a todos / las oculta de golpe.
export function BulkBar({
  worldId,
  columns,
  pageIds,
  run,
  onClear,
  onReveal,
}: {
  worldId: string;
  columns: Column[];
  pageIds: string[];
  run: (action: () => Promise<FormState>) => void;
  onClear: () => void;
  onReveal: (visibility: "all" | "gm") => void;
}) {
  const editable = columns.filter(
    (column) => column.type !== "image" && (column.type !== "date" || column.calendar),
  );
  const [columnId, setColumnId] = useState("");
  const [value, setValue] = useState<Record<string, unknown> | null>(null);
  const column = editable.find((item) => item.id === columnId);

  const choose = (id: string) => {
    setColumnId(id);
    const next = editable.find((item) => item.id === id);
    setValue(next?.type === "checkbox" ? { checked: true } : null);
  };
  // Un valor "vacío" válido para cada tipo (así también se puede borrar en bloque)
  const emptyValue = (item: Column): Record<string, unknown> => {
    switch (item.type) {
      case "number":
        return { number: null };
      case "select":
        return { option_id: null };
      case "multi_select":
        return { option_ids: [] };
      case "relation":
        return { page_ids: [] };
      case "checkbox":
        return { checked: false };
      case "date":
        return { day: null, precision: "year" };
      default:
        return { text: "" };
    }
  };
  // La relación se edita como {"pages": [...]} pero se guarda como {"page_ids": [...]}
  const toSave = (item: Column) => value ?? emptyValue(item);

  return (
    <div
      role="region"
      aria-label={es.collections.bulkTitle}
      className="border-wiki-accent bg-wiki-panel rounded-wiki flex flex-wrap items-center gap-2 border p-2 text-sm"
    >
      <span className="font-bold">{es.collections.selectedCount(pageIds.length)}</span>
      <select
        value={columnId}
        onChange={(event) => choose(event.target.value)}
        aria-label={es.collections.bulkColumn}
        className={inputClass}
      >
        <option value="">{es.collections.bulkColumn}</option>
        {editable.map((item) => (
          <option key={item.id} value={item.id}>
            {item.label}
          </option>
        ))}
      </select>
      {column && (
        <span className="flex min-w-40 items-center">
          <BulkValue
            key={column.id}
            worldId={worldId}
            column={column}
            value={value}
            onChange={setValue}
          />
        </span>
      )}
      {column && (
        <button
          type="button"
          disabled={!canApplyBulk(column, value)}
          onClick={() =>
            run(() =>
              setCellValues({
                worldId,
                pageIds,
                propertyId: column.id,
                type: column.type,
                value: toSave(column),
              }),
            )
          }
          className="bg-wiki-accent text-wiki-bg rounded-wiki px-2 py-1 text-xs font-bold disabled:opacity-50"
        >
          {es.collections.bulkApply}
        </button>
      )}
      <span className="flex-1" />
      <button
        type="button"
        onClick={() => onReveal("all")}
        className="flex items-center gap-1 text-xs text-[var(--vis-custom)]"
      >
        <EyeIcon size={12} /> {es.collections.revealSelected}
      </button>
      <button
        type="button"
        onClick={() => onReveal("gm")}
        className="flex items-center gap-1 text-xs text-[var(--vis-gm)]"
      >
        <LockSimpleIcon size={12} /> {es.collections.hideSelected}
      </button>
      <button
        type="button"
        onClick={onClear}
        aria-label={es.collections.clearSelection}
        className="text-wiki-muted hover:text-wiki-text"
      >
        <XIcon size={14} />
      </button>
    </div>
  );
}

/** El valor que se pondrá en todas las filas marcadas (aún sin guardar). */
function BulkValue({
  worldId,
  column,
  value,
  onChange,
}: {
  worldId: string;
  column: Column;
  value: Record<string, unknown> | null;
  onChange: (value: Record<string, unknown> | null) => void;
}) {
  switch (column.type) {
    case "number":
      return (
        <input
          type="number"
          aria-label={es.collections.bulkValue}
          onChange={(event) =>
            onChange({ number: event.target.value === "" ? null : Number(event.target.value) })
          }
          className={`${inputClass} w-28`}
        />
      );
    case "checkbox":
      return (
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={value?.checked === true}
            onChange={(event) => onChange({ checked: event.target.checked })}
            className="accent-wiki-accent"
          />
          {es.collections.checked}
        </label>
      );
    case "select":
      return (
        <select
          aria-label={es.collections.bulkValue}
          onChange={(event) => onChange({ option_id: event.target.value || null })}
          className={inputClass}
        >
          <option value="">{es.infobox.noValue}</option>
          {column.options.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      );
    case "multi_select":
      return (
        <MultiSelectEditor
          label={es.collections.bulkValue}
          options={column.options}
          value={value}
          onChange={(option_ids) => onChange({ option_ids })}
        />
      );
    case "relation": {
      // El editor muestra las páginas elegidas; aquí se guardan sus ids
      const ids = Array.isArray(value?.page_ids) ? (value.page_ids as string[]) : [];
      const titles = (value?.titles ?? {}) as Record<string, string>;
      return (
        <RelationEditor
          worldId={worldId}
          label={es.collections.bulkValue}
          value={{ pages: ids.map((pageId) => ({ id: pageId, title: titles[pageId] ?? "…" })) }}
          collectionId={column.relation.collectionId}
          multiple={column.relation.multiple}
          onChange={(page_ids, picked) =>
            onChange({
              page_ids,
              titles: { ...titles, ...(picked ? { [picked.id]: picked.title } : {}) },
            })
          }
        />
      );
    }
    case "date": {
      const date = propertyValueSchemas.date.safeParse(value);
      return (
        column.calendar && (
          <DateInput
            calendar={column.calendar}
            value={date.success ? date.data : { day: null, precision: "year" }}
            onChange={onChange}
          />
        )
      );
    }
    default:
      return (
        <input
          aria-label={es.collections.bulkValue}
          maxLength={500}
          onChange={(event) => onChange({ text: event.target.value })}
          className={inputClass}
        />
      );
  }
}
