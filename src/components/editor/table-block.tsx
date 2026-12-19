"use client";

import { useRef, useState } from "react";
import { ColumnsPlusRightIcon } from "@/components/icons/columns-plus-right";
import { RowsPlusBottomIcon } from "@/components/icons/rows-plus-bottom";
import { TrashIcon } from "@/components/icons/trash";
import { es } from "@/i18n/es";
import {
  addCol,
  addRow,
  canAddCol,
  canAddRow,
  removeCol,
  removeRow,
  setCell,
  type TableData,
} from "@/lib/blocks/table";

// El editor de una tabla simple: una cuadrícula de celdas de texto. Las opciones (agregar o quitar
// filas y columnas, encabezado) están siempre a la vista debajo, sin depender del hover: en el móvil
// se usan igual. «Quitar fila/columna» actúa sobre la celda donde está el cursor.
export function TableBlock({
  table,
  onChange,
}: {
  table: TableData;
  onChange: (next: TableData, kind: "text" | "structure") => void;
}) {
  const [at, setAt] = useState({ row: 0, col: 0 });
  const grid = useRef<HTMLTableElement>(null);
  const text = es.blocks.table;
  const rowCount = table.rows.length;
  const colCount = table.rows[0]?.length ?? 1;
  // la celda marcada puede haber desaparecido al quitar una fila o columna
  const row = Math.min(at.row, rowCount - 1);
  const col = Math.min(at.col, colCount - 1);

  const focusCell = (r: number, c: number) =>
    requestAnimationFrame(() => {
      grid.current
        ?.querySelector<HTMLElement>(`[data-cell="${r}-${c}"]`)
        ?.focus({ preventScroll: false });
    });

  const onKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>, r: number, c: number) => {
    // Tab en la última celda agrega una fila (como en una hoja de cálculo)
    if (event.key === "Tab" && !event.shiftKey && r === rowCount - 1 && c === colCount - 1) {
      if (canAddRow(table)) {
        event.preventDefault();
        onChange(addRow(table), "structure");
        focusCell(r + 1, 0);
      }
    }
  };

  return (
    <div className="flex flex-col gap-1.5">
      <div className="wiki-inset-focus overflow-x-auto">
        <table
          ref={grid}
          aria-label={text.label}
          className="wiki-surface border-wiki-border w-full border-collapse overflow-hidden border text-sm"
        >
          <tbody>
            {table.rows.map((cells, r) => (
              <tr key={r}>
                {cells.map((cell, c) => (
                  <td
                    key={c}
                    className={`border-wiki-border min-w-28 border p-0 align-top ${
                      table.header && r === 0 ? "bg-wiki-header" : ""
                    }`}
                  >
                    <textarea
                      data-cell={`${r}-${c}`}
                      value={cell}
                      rows={1}
                      aria-label={text.cell(r + 1, c + 1)}
                      onFocus={() => setAt({ row: r, col: c })}
                      onKeyDown={(event) => onKeyDown(event, r, c)}
                      onChange={(event) =>
                        onChange(setCell(table, r, c, event.target.value), "text")
                      }
                      className={`field-sizing-content block w-full resize-none bg-transparent px-2 py-1.5 outline-none focus-visible:bg-[var(--wiki-hover)] ${
                        table.header && r === 0 ? "text-wiki-header-fg font-bold" : ""
                      }`}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div
        role="group"
        aria-label={text.tools}
        className="text-wiki-muted flex flex-wrap items-center gap-1 text-xs"
      >
        <ToolButton
          label={text.addRow}
          disabled={!canAddRow(table)}
          onClick={() => onChange(addRow(table, row), "structure")}
        >
          <RowsPlusBottomIcon size={16} />
        </ToolButton>
        <ToolButton
          label={text.addCol}
          disabled={!canAddCol(table)}
          onClick={() => onChange(addCol(table, col), "structure")}
        >
          <ColumnsPlusRightIcon size={16} />
        </ToolButton>
        <ToolButton
          label={text.removeRow}
          disabled={rowCount <= 1}
          danger
          onClick={() => onChange(removeRow(table, row), "structure")}
        >
          <TrashIcon size={14} />
        </ToolButton>
        <ToolButton
          label={text.removeCol}
          disabled={colCount <= 1}
          danger
          onClick={() => onChange(removeCol(table, col), "structure")}
        >
          <TrashIcon size={14} />
        </ToolButton>
        <label className="ml-1 flex min-h-8 items-center gap-1.5 px-1 [@media(pointer:coarse)]:min-h-11">
          <input
            type="checkbox"
            checked={table.header}
            onChange={(event) => onChange({ ...table, header: event.target.checked }, "structure")}
            className="accent-wiki-accent"
          />
          {text.header}
        </label>
      </div>
    </div>
  );
}

function ToolButton({
  label,
  disabled,
  danger = false,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  danger?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      className={`border-wiki-border hover:bg-wiki-hover rounded-wiki flex min-h-8 items-center gap-1 border px-2 disabled:opacity-40 [@media(pointer:coarse)]:min-h-11 ${
        danger ? "hover:text-wiki-danger" : "hover:text-wiki-text"
      }`}
    >
      {children}
      <span>{label}</span>
    </button>
  );
}
