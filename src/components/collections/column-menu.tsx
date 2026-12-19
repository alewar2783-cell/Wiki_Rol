"use client";

import { ArrowLeftIcon } from "@/components/icons/arrow-left";
import { ArrowRightIcon } from "@/components/icons/arrow-right";
import { TrashIcon } from "@/components/icons/trash";
import { XIcon } from "@/components/icons/x";
import { useEffect, useRef } from "react";
import { ExpansionSelect } from "@/components/expansions/expansion-select";
import { VisibilityPicker } from "@/components/visibility/visibility-picker";
import { es } from "@/i18n/es";
import type { Column } from "@/lib/collections/table";
import type { AudienceGroups, VisibilityValue } from "@/lib/visibility";
import { moveColumn, setRelationConfig } from "@/server/actions/collections";
import { deleteProperty, setInfoboxVisibility, updateProperty } from "@/server/actions/infobox";
import type { FormState } from "@/server/actions/worlds";
import type { ExpansionOption } from "@/server/queries/expansions";

type Run = (action: () => Promise<FormState>) => void;

const MENU_WIDTH = 288;

const inputClass =
  "border-wiki-border bg-wiki-bg rounded-wiki w-full min-w-0 border px-2 py-0.5 text-sm";

// Menú de una columna para el GM: nombre, opciones, relación, quién la ve (PERM-06), mover y
// borrar. Todo se aplica al momento (la tabla se refresca con lo que guarda la base).
export function ColumnMenu({
  at,
  column,
  columns,
  audiences,
  collections,
  expansions,
  expansionId,
  run,
  onClose,
}: {
  /** Dónde dibujarlo (coordenadas de la ventana). */
  at: { x: number; y: number };
  column: Column;
  /** Todas las columnas, en orden (para mover). */
  columns: Column[];
  audiences: AudienceGroups;
  /** Colecciones del mundo, para restringir una relación. */
  collections: { id: string; title: string }[];
  /** Expansiones del mundo y de cuál es esta columna (EXP-02). */
  expansions: ExpansionOption[];
  expansionId: string | null;
  run: Run;
  onClose: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onDown = (event: MouseEvent) => {
      if (box.current && !box.current.contains(event.target as Node)) onClose();
    };
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const index = columns.findIndex((item) => item.id === column.id);
  const move = (to: number) => {
    // Las vecinas en el sitio nuevo (sin contar la que se mueve)
    const rest = columns.filter((item) => item.id !== column.id);
    run(() => moveColumn(column.id, rest[to - 1]?.position ?? null, rest[to]?.position ?? null));
  };
  const visibility: VisibilityValue = {
    visibility:
      column.visibility === "gm" || column.visibility === "custom" ? column.visibility : "all",
    visibleTo: column.visibleTo,
  };

  return (
    <div
      ref={box}
      role="dialog"
      aria-label={es.collections.columnMenu(column.label)}
      style={{
        top: Math.min(at.y, window.innerHeight - 120),
        left: Math.max(8, Math.min(at.x, window.innerWidth - MENU_WIDTH - 8)),
        width: MENU_WIDTH,
      }}
      className="border-wiki-border bg-wiki-panel text-wiki-text rounded-wiki fixed z-50 flex max-h-[80vh] flex-col gap-3 overflow-y-auto border p-3 text-sm font-normal shadow-lg"
    >
      <div className="flex items-center gap-2">
        <input
          autoFocus
          defaultValue={column.label}
          aria-label={es.infobox.rename}
          onBlur={(event) => {
            const label = event.target.value;
            if (label.trim() && label !== column.label)
              run(() => updateProperty(column.id, { label }));
          }}
          onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
          className={`${inputClass} font-bold`}
        />
        <button
          type="button"
          onClick={onClose}
          aria-label={es.search.close}
          className="text-wiki-muted"
        >
          <XIcon size={14} />
        </button>
      </div>
      <p className="text-wiki-muted text-xs">{es.infobox.types[column.type]}</p>

      {(column.type === "select" || column.type === "multi_select") && (
        <div className="flex flex-col gap-1">
          <p className="text-wiki-muted text-xs tracking-wide uppercase">
            {es.collections.options}
          </p>
          {column.options.map((option) => (
            <div key={option.id} className="flex items-center gap-1">
              <input
                defaultValue={option.label}
                aria-label={es.collections.optionName}
                onBlur={(event) => {
                  const label = event.target.value.trim();
                  if (!label || label === option.label) return;
                  run(() =>
                    updateProperty(column.id, {
                      options: column.options.map((item) =>
                        item.id === option.id ? { ...item, label } : item,
                      ),
                    }),
                  );
                }}
                className={inputClass}
              />
              <button
                type="button"
                aria-label={es.collections.removeOption(option.label)}
                onClick={() =>
                  run(() =>
                    updateProperty(column.id, {
                      options: column.options.filter((item) => item.id !== option.id),
                    }),
                  )
                }
                className="text-wiki-muted hover:text-wiki-danger"
              >
                <XIcon size={12} />
              </button>
            </div>
          ))}
          <input
            placeholder={es.infobox.newOption}
            aria-label={es.infobox.newOption}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return;
              const label = event.currentTarget.value.trim();
              event.currentTarget.value = "";
              if (!label) return;
              run(() =>
                updateProperty(column.id, {
                  options: [...column.options, { id: crypto.randomUUID().slice(0, 8), label }],
                }),
              );
            }}
            className={inputClass}
          />
        </div>
      )}

      {column.type === "relation" && (
        <div className="flex flex-col gap-1">
          <label className="flex flex-col gap-1">
            <span className="text-wiki-muted text-xs tracking-wide uppercase">
              {es.collections.relationTarget}
            </span>
            <select
              defaultValue={column.relation.collectionId ?? ""}
              onChange={(event) =>
                run(() =>
                  setRelationConfig(column.id, {
                    collectionId: event.target.value || null,
                    multiple: column.relation.multiple,
                  }),
                )
              }
              className={inputClass}
            >
              <option value="">{es.collections.anyPage}</option>
              {collections.map((collection) => (
                <option key={collection.id} value={collection.id}>
                  {collection.title}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              defaultChecked={column.relation.multiple}
              onChange={(event) =>
                run(() =>
                  setRelationConfig(column.id, {
                    collectionId: column.relation.collectionId,
                    multiple: event.target.checked,
                  }),
                )
              }
              className="accent-wiki-accent"
            />
            {es.collections.multiple}
          </label>
        </div>
      )}

      <ExpansionSelect
        key={expansionId ?? ""}
        target="column"
        targetId={column.id}
        value={expansionId}
        expansions={expansions}
      />

      <VisibilityPicker
        value={visibility}
        groups={audiences}
        inheritLabel={es.collections.columnAsEntry}
        onChange={(value) => run(() => setInfoboxVisibility("property", column.id, value))}
      />

      <div className="flex items-center justify-between gap-2">
        <div className="flex gap-1">
          <button
            type="button"
            disabled={index <= 0}
            onClick={() => move(index - 1)}
            aria-label={es.collections.moveLeft}
            className="text-wiki-muted hover:text-wiki-text disabled:opacity-30"
          >
            <ArrowLeftIcon size={14} />
          </button>
          <button
            type="button"
            disabled={index >= columns.length - 1}
            onClick={() => move(index + 1)}
            aria-label={es.collections.moveRight}
            className="text-wiki-muted hover:text-wiki-text disabled:opacity-30"
          >
            <ArrowRightIcon size={14} />
          </button>
        </div>
        <button
          type="button"
          onClick={() => {
            if (window.confirm(es.collections.deleteColumn(column.label))) {
              onClose();
              run(() => deleteProperty(column.id));
            }
          }}
          className="text-wiki-danger flex items-center gap-1 text-xs"
        >
          <TrashIcon size={12} /> {es.infobox.delete}
        </button>
      </div>
    </div>
  );
}
