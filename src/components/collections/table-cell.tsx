"use client";

import { CheckIcon } from "@/components/icons/check";
import { useEffect, useRef } from "react";
import { DateInput } from "@/components/calendar/date-input";
import { PropertyAudio } from "@/components/audio/property-audio";
import { RelatedPages } from "@/components/infobox/infobox-view";
import { MultiSelectEditor, RelationEditor } from "@/components/infobox/value-editors";
import { es } from "@/i18n/es";
import { propertyValueSchemas } from "@/lib/infobox/schema";
import { pageHref } from "@/lib/page-path";
import { type Column, columnText } from "@/lib/collections/table";
import type { ImageInfo } from "@/server/queries/assets";

type Value = Record<string, unknown> | null;

/** Lo que se ve en una celda (sin editar). */
export function CellDisplay({
  column,
  value,
  images,
  worldSlug,
  entry,
}: {
  column: Column;
  value: Value;
  images: Record<string, ImageInfo>;
  worldSlug: string;
  /** La entrada (página) dueña de la celda: a ella vuelve «Volver al origen» de un audio. */
  entry?: { id: string; title: string };
}) {
  switch (column.type) {
    case "checkbox":
      return value?.checked === true ? (
        <CheckIcon size={14} className="text-wiki-accent" aria-label={es.infobox.yes} />
      ) : null;
    case "relation":
      return value ? <RelatedPages value={value} worldSlug={worldSlug} compact /> : null;
    case "image": {
      const image = typeof value?.asset_id === "string" ? images[value.asset_id] : undefined;
      return image ? (
        // eslint-disable-next-line @next/next/no-img-element -- URL firmada que caduca
        <img src={image.thumbUrl} alt="" className="rounded-wiki h-7 w-7 object-cover" />
      ) : null;
    }
    case "audio":
      return entry && typeof value?.asset_id === "string" ? (
        <PropertyAudio
          worldSlug={worldSlug}
          propertyId={column.id}
          label={column.label}
          assetId={value.asset_id}
          pageHref={pageHref(worldSlug, entry.id, entry.title)}
        />
      ) : null;
    case "number":
      return <span className="block text-right tabular-nums">{columnText(column, value)}</span>;
    default:
      return <span className="block truncate">{columnText(column, value)}</span>;
  }
}

/**
 * Editor de una celda (solo el GM). Texto y número se guardan con Enter o al salir; Escape
 * cancela. Opciones, etiquetas y relación se guardan con cada cambio.
 */
export function CellEditor({
  worldId,
  column,
  value,
  onSave,
  onClose,
}: {
  worldId: string;
  column: Column;
  value: Value;
  onSave: (value: Record<string, unknown>) => void;
  onClose: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);

  // Clic fuera del editor = terminar
  useEffect(() => {
    const onDown = (event: MouseEvent) => {
      if (!box.current || box.current.contains(event.target as Node)) return;
      // salir del campo antes de desmontarlo, para que guarde lo escrito
      const focused = document.activeElement;
      if (focused instanceof HTMLElement && box.current.contains(focused)) focused.blur();
      onClose();
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [onClose]);

  const inputClass =
    "border-wiki-accent bg-wiki-bg rounded-wiki w-full min-w-0 border px-2 py-0.5 text-sm outline-none";
  const keys = (save: () => void) => (event: React.KeyboardEvent) => {
    if (event.key === "Escape") onClose();
    if (event.key === "Enter") {
      event.preventDefault();
      save();
      onClose();
    }
  };

  let editor: React.ReactNode;
  switch (column.type) {
    case "number": {
      const save = (raw: string) => {
        const number = raw === "" ? null : Number(raw);
        if (number === null || Number.isFinite(number)) onSave({ number });
      };
      editor = (
        <input
          autoFocus
          type="number"
          defaultValue={typeof value?.number === "number" ? value.number : ""}
          aria-label={column.label}
          onKeyDown={(event) => keys(() => save(event.currentTarget.value))(event)}
          onBlur={(event) => save(event.target.value)}
          className={inputClass}
        />
      );
      break;
    }
    case "select":
      editor = (
        <select
          autoFocus
          defaultValue={typeof value?.option_id === "string" ? value.option_id : ""}
          aria-label={column.label}
          onChange={(event) => {
            onSave({ option_id: event.target.value || null });
            onClose();
          }}
          onKeyDown={(event) => event.key === "Escape" && onClose()}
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
      break;
    case "multi_select":
      editor = (
        <MultiSelectEditor
          label={column.label}
          options={column.options}
          value={value}
          onChange={(option_ids) => onSave({ option_ids })}
          open
        />
      );
      break;
    case "relation":
      editor = (
        <div className="border-wiki-border bg-wiki-panel rounded-wiki w-72 border p-2 shadow-lg">
          <RelationEditor
            worldId={worldId}
            label={column.label}
            value={value}
            collectionId={column.relation.collectionId}
            multiple={column.relation.multiple}
            onChange={(page_ids) => onSave({ page_ids })}
            autoFocus
          />
        </div>
      );
      break;
    case "date": {
      const date = propertyValueSchemas.date.safeParse(value);
      editor = column.calendar && (
        <div
          className="border-wiki-border bg-wiki-panel rounded-wiki w-64 border p-2 shadow-lg"
          onKeyDown={(event) => event.key === "Escape" && onClose()}
        >
          <DateInput
            autoFocus
            calendar={column.calendar}
            value={date.success ? date.data : { day: null, precision: "year" }}
            onChange={onSave}
          />
        </div>
      );
      break;
    }
    default: {
      const save = (text: string) => {
        if (text !== (value?.text ?? "")) onSave({ text });
      };
      editor = (
        <input
          autoFocus
          defaultValue={typeof value?.text === "string" ? value.text : ""}
          maxLength={500}
          aria-label={column.label}
          onKeyDown={(event) => keys(() => save(event.currentTarget.value))(event)}
          onBlur={(event) => save(event.target.value)}
          className={inputClass}
        />
      );
    }
  }

  return (
    <div ref={box} className="absolute top-0 left-0 z-30 min-w-full">
      {editor}
    </div>
  );
}

/** Tipos que se editan dentro de la celda (la casilla se marca directamente; la imagen, en la página). */
export const editableInCell = (column: Column) =>
  column.type !== "checkbox" &&
  column.type !== "image" &&
  column.type !== "audio" &&
  // sin su calendario no hay con qué escribir la fecha
  (column.type !== "date" || !!column.calendar);
