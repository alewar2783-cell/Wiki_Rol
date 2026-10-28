"use client";

import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  FileText,
  Lock,
  MoreHorizontal,
  Plus,
  Search,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useMemo, useRef, useState, useTransition } from "react";
import { es } from "@/i18n/es";
import {
  canGroupBy,
  type Column,
  type ColumnFilter,
  type Entry,
  filterEntries,
  groupEntries,
  type Sort,
  sortEntries,
} from "@/lib/collections/table";
import { propertyTypes } from "@/lib/infobox/schema";
import type { AudienceGroups } from "@/lib/visibility";
import { addColumn, createEntry, setEntriesVisibility } from "@/server/actions/collections";
import { setPropertyValue } from "@/server/actions/infobox";
import type { FormState } from "@/server/actions/worlds";
import type { ImageInfo } from "@/server/queries/assets";
import type { CollectionData } from "@/server/queries/collections";
import { BulkBar } from "./bulk-bar";
import { ColumnMenu } from "./column-menu";
import { CellDisplay, CellEditor, editableInCell } from "./table-cell";
import { useVirtualRows } from "./use-virtual-rows";

const ROW_HEIGHT = 36;
const TITLE_WIDTH = 240;
const DEFAULT_WIDTH = 160;
const MIN_WIDTH = 60;

type Run = (action: () => Promise<FormState>) => void;
type Row =
  { kind: "group"; key: string; label: string; count: number } | { kind: "entry"; entry: Entry };

const inputClass = "border-wiki-border bg-wiki-bg rounded-wiki min-w-0 border px-2 py-1 text-sm";

// Vista Tabla de una colección (DB-07). Llega ya filtrada por la base: el jugador solo recibe
// las filas y columnas que puede ver. Ordenar, filtrar y agrupar es local; el GM además edita
// celdas, columnas y varias filas a la vez.
export function CollectionTable({
  worldId,
  worldSlug,
  data,
  images,
  editing,
  audiences,
  collections,
}: {
  worldId: string;
  worldSlug: string;
  data: CollectionData;
  images: Record<string, ImageInfo>;
  /** El GM (sin "Ver como…"). */
  editing: boolean;
  audiences: AudienceGroups | null;
  collections: { id: string; title: string }[];
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ColumnFilter>({ columnId: "", value: "" });
  const [sort, setSort] = useState<Sort | null>(null);
  const [groupBy, setGroupBy] = useState("");
  const [widths, setWidths] = useState<Record<string, number>>({});
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editingCell, setEditingCell] = useState<{ entryId: string; columnId: string } | null>(
    null,
  );
  // Menú de columna abierto: su id y dónde dibujarlo (flota sobre la página, no se recorta)
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const scroller = useRef<HTMLDivElement>(null);

  const run: Run = useCallback(
    (action) =>
      startTransition(async () => {
        const result = await action();
        setError(result.error);
      }),
    [],
  );
  const closeEditor = useCallback(() => setEditingCell(null), []);
  const closeMenu = useCallback(() => setMenu(null), []);

  const { columns } = data;
  const filtered = useMemo(
    () => filterEntries(data.entries, columns, query, filter.columnId ? [filter] : []),
    [data.entries, columns, query, filter],
  );
  const sorted = useMemo(() => sortEntries(filtered, columns, sort), [filtered, columns, sort]);
  const groupColumn = columns.find((column) => column.id === groupBy && canGroupBy(column));
  const rows: Row[] = useMemo(() => {
    if (!groupColumn) return sorted.map((entry) => ({ kind: "entry", entry }));
    return groupEntries(sorted, groupColumn, [es.infobox.yes, es.infobox.no]).flatMap((group) => [
      {
        kind: "group" as const,
        key: group.key,
        label: group.label ?? es.collections.noValueGroup,
        count: group.entries.length,
      },
      ...group.entries.map((entry) => ({ kind: "entry" as const, entry })),
    ]);
  }, [sorted, groupColumn]);
  const { start, end, total } = useVirtualRows(scroller, rows.length, ROW_HEIGHT);

  const widthOf = (id: string) => widths[id] ?? (id === "title" ? TITLE_WIDTH : DEFAULT_WIDTH);
  const template = [
    ...(editing ? ["2rem"] : []),
    `${widthOf("title")}px`,
    ...columns.map((column) => `${widthOf(column.id)}px`),
    ...(editing ? ["3rem"] : []),
  ].join(" ");

  const toggleSort = (by: string) =>
    setSort((current) =>
      current?.by !== by ? { by, dir: "asc" } : current.dir === "asc" ? { by, dir: "desc" } : null,
    );
  const resize = (id: string) => (event: React.PointerEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const startWidth = widthOf(id);
    const onMove = (move: PointerEvent) =>
      setWidths((current) => ({
        ...current,
        [id]: Math.max(MIN_WIDTH, startWidth + move.clientX - startX),
      }));
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };
  const saveCell = (entry: Entry, column: Column, value: Record<string, unknown>) =>
    run(() =>
      setPropertyValue({
        worldId,
        pageId: entry.id,
        propertyId: column.id,
        type: column.type,
        value,
      }),
    );
  const filterColumn = columns.find((column) => column.id === filter.columnId);
  const allShownSelected = sorted.length > 0 && sorted.every((entry) => selected.has(entry.id));

  return (
    <section aria-label={es.collections.table} className="flex flex-col gap-3">
      {/* Barra: buscar, filtrar por una columna y agrupar */}
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative flex min-w-48 flex-1 items-center">
          <Search size={14} className="text-wiki-muted absolute left-2" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={es.collections.searchPlaceholder}
            aria-label={es.collections.searchPlaceholder}
            className={`${inputClass} w-full pl-7`}
          />
        </label>
        <select
          value={filter.columnId}
          onChange={(event) => setFilter({ columnId: event.target.value, value: "" })}
          aria-label={es.collections.filterBy}
          className={inputClass}
        >
          <option value="">{es.collections.filterBy}</option>
          {columns
            .filter((column) => column.type !== "image")
            .map((column) => (
              <option key={column.id} value={column.id}>
                {column.label}
              </option>
            ))}
        </select>
        {filterColumn &&
          (filterColumn.type === "select" ||
          filterColumn.type === "multi_select" ||
          filterColumn.type === "checkbox" ? (
            <select
              value={filter.value}
              onChange={(event) => setFilter({ ...filter, value: event.target.value })}
              aria-label={es.collections.filterValue(filterColumn.label)}
              className={inputClass}
            >
              <option value="">{es.collections.any}</option>
              {filterColumn.type === "checkbox" ? (
                <>
                  <option value="true">{es.infobox.yes}</option>
                  <option value="false">{es.infobox.no}</option>
                </>
              ) : (
                filterColumn.options.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))
              )}
            </select>
          ) : (
            <input
              value={filter.value}
              onChange={(event) => setFilter({ ...filter, value: event.target.value })}
              placeholder={
                filterColumn.type === "number" ? es.collections.numberHint : es.collections.contains
              }
              aria-label={es.collections.filterValue(filterColumn.label)}
              className={`${inputClass} w-32`}
            />
          ))}
        <select
          value={groupBy}
          onChange={(event) => setGroupBy(event.target.value)}
          aria-label={es.collections.groupBy}
          className={inputClass}
        >
          <option value="">{es.collections.noGroup}</option>
          {columns.filter(canGroupBy).map((column) => (
            <option key={column.id} value={column.id}>
              {es.collections.groupByColumn(column.label)}
            </option>
          ))}
        </select>
        <span className="text-wiki-muted text-sm" aria-live="polite">
          {sorted.length === data.entries.length
            ? es.collections.entryCount(data.entries.length)
            : es.collections.shownOf(sorted.length, data.entries.length)}
        </span>
      </div>

      {editing && selected.size > 0 && (
        <BulkBar
          worldId={worldId}
          columns={columns}
          pageIds={[...selected]}
          run={run}
          onClear={() => setSelected(new Set())}
          onReveal={(visibility) => run(() => setEntriesVisibility([...selected], visibility))}
        />
      )}

      {/* La tabla: la cabecera queda fija arriba y solo se dibujan las filas que se ven */}
      <div
        ref={scroller}
        role="table"
        aria-label={data.title}
        aria-rowcount={sorted.length + 1}
        className={`border-wiki-border bg-wiki-panel rounded-wiki relative max-h-[70vh] overflow-auto border ${
          pending ? "opacity-80" : ""
        }`}
      >
        <div className="min-w-max">
          <div
            role="row"
            className="bg-wiki-header text-wiki-header-fg sticky top-0 z-20 grid text-xs font-bold"
            style={{ gridTemplateColumns: template, height: ROW_HEIGHT }}
          >
            {editing && (
              <span role="columnheader" className="flex items-center justify-center">
                <input
                  type="checkbox"
                  checked={allShownSelected}
                  onChange={(event) =>
                    setSelected(
                      event.target.checked ? new Set(sorted.map((entry) => entry.id)) : new Set(),
                    )
                  }
                  aria-label={es.collections.selectAll}
                  className="accent-wiki-accent"
                />
              </span>
            )}
            <HeaderCell
              label={es.collections.nameColumn}
              sort={sort?.by === "title" ? sort.dir : null}
              onSort={() => toggleSort("title")}
              onResize={resize("title")}
            />
            {columns.map((column) => (
              <HeaderCell
                key={column.id}
                label={column.label}
                sort={sort?.by === column.id ? sort.dir : null}
                onSort={() => toggleSort(column.id)}
                onResize={resize(column.id)}
                hidden={editing && (column.visibility === "gm" || column.visibility === "custom")}
                onMenu={
                  editing
                    ? (rect) =>
                        setMenu(
                          menu?.id === column.id
                            ? null
                            : { id: column.id, x: rect.left, y: rect.bottom + 4 },
                        )
                    : undefined
                }
              >
                {menu?.id === column.id && audiences && (
                  <ColumnMenu
                    at={menu}
                    column={column}
                    columns={columns}
                    audiences={audiences}
                    collections={collections}
                    run={run}
                    onClose={closeMenu}
                  />
                )}
              </HeaderCell>
            ))}
            {editing && (
              <span role="columnheader" className="relative flex items-center justify-center">
                <AddColumn worldId={worldId} collectionId={data.id} run={run} />
              </span>
            )}
          </div>

          {rows.length === 0 ? (
            <p className="text-wiki-muted p-4 text-sm">
              {data.entries.length === 0 ? es.collections.empty : es.collections.noMatches}
            </p>
          ) : (
            <div className="relative" style={{ height: total }}>
              {rows.slice(start, end).map((row, offset) => {
                const top = (start + offset) * ROW_HEIGHT;
                if (row.kind === "group") {
                  return (
                    <div
                      key={`group-${row.key}`}
                      role="row"
                      className="bg-wiki-canvas text-wiki-accent absolute inset-x-0 flex items-center gap-2 px-3 text-sm font-bold"
                      style={{ top, height: ROW_HEIGHT }}
                    >
                      {row.label}
                      <span className="text-wiki-muted text-xs font-normal">{row.count}</span>
                    </div>
                  );
                }
                const { entry } = row;
                return (
                  <div
                    key={`${groupColumn ? `${offset}-` : ""}${entry.id}`}
                    role="row"
                    className="border-wiki-border hover:bg-wiki-canvas/60 absolute inset-x-0 grid border-t text-sm"
                    style={{ top, height: ROW_HEIGHT, gridTemplateColumns: template }}
                  >
                    {editing && (
                      <span role="cell" className="flex items-center justify-center">
                        <input
                          type="checkbox"
                          checked={selected.has(entry.id)}
                          onChange={(event) =>
                            setSelected((current) => {
                              const next = new Set(current);
                              if (event.target.checked) next.add(entry.id);
                              else next.delete(entry.id);
                              return next;
                            })
                          }
                          aria-label={es.collections.selectEntry(entry.title)}
                          className="accent-wiki-accent"
                        />
                      </span>
                    )}
                    <span role="cell" className="flex min-w-0 items-center gap-1.5 px-2">
                      {entry.icon ? (
                        <span aria-hidden>{entry.icon}</span>
                      ) : (
                        <FileText size={14} className="text-wiki-muted shrink-0" />
                      )}
                      <Link
                        href={`/w/${worldSlug}/p/${entry.id}`}
                        data-mention-id={entry.id}
                        className="text-wiki-link min-w-0 truncate hover:underline"
                      >
                        {entry.title}
                      </Link>
                      {entry.visibility === "gm" && (
                        <Lock
                          size={12}
                          className="shrink-0 text-[var(--vis-gm)]"
                          aria-label={es.pages.badgeGm}
                        />
                      )}
                      {entry.visibility === "custom" && (
                        <Eye
                          size={12}
                          className="shrink-0 text-[var(--vis-custom)]"
                          aria-label={es.pages.badgeCustom}
                        />
                      )}
                      {!entry.knownByActive && (
                        <AlertTriangle
                          size={12}
                          className="shrink-0 text-[var(--vis-unknown)]"
                          aria-label={es.pages.unknownBanner}
                        />
                      )}
                    </span>
                    {columns.map((column) => {
                      const value = entry.cells[column.id] ?? null;
                      const isEditing =
                        editingCell?.entryId === entry.id && editingCell.columnId === column.id;
                      const hiddenCell = editing && entry.cellVisibility[column.id];
                      return (
                        <span
                          key={column.id}
                          role="cell"
                          className={`relative flex min-w-0 items-center gap-1 px-2 ${
                            editing ? "cursor-pointer" : ""
                          }`}
                          onClick={() => {
                            if (!editing || isEditing) return;
                            if (column.type === "checkbox") {
                              saveCell(entry, column, { checked: value?.checked !== true });
                            } else if (editableInCell(column)) {
                              setEditingCell({ entryId: entry.id, columnId: column.id });
                            }
                          }}
                        >
                          <span className="min-w-0 flex-1 overflow-hidden whitespace-nowrap">
                            <CellDisplay
                              column={column}
                              value={value}
                              images={images}
                              worldSlug={worldSlug}
                            />
                          </span>
                          {hiddenCell && (
                            <Lock
                              size={10}
                              className="shrink-0 text-[var(--vis-gm)]"
                              aria-label={es.collections.hiddenCell}
                            />
                          )}
                          {isEditing && (
                            <CellEditor
                              worldId={worldId}
                              column={column}
                              value={value}
                              onSave={(next) => saveCell(entry, column, next)}
                              onClose={closeEditor}
                            />
                          )}
                        </span>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {editing && <NewEntry worldId={worldId} data={data} onError={setError} />}
      {error && <p className="text-wiki-danger text-sm">{error}</p>}
    </section>
  );
}

function HeaderCell({
  label,
  sort,
  onSort,
  onResize,
  onMenu,
  hidden = false,
  children,
}: {
  label: string;
  sort: "asc" | "desc" | null;
  onSort: () => void;
  onResize: (event: React.PointerEvent) => void;
  onMenu?: (rect: DOMRect) => void;
  hidden?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <span
      role="columnheader"
      aria-sort={sort === "asc" ? "ascending" : sort === "desc" ? "descending" : "none"}
      className="relative flex min-w-0 items-center gap-1 px-2"
    >
      <button
        type="button"
        onClick={onSort}
        title={es.collections.sortBy(label)}
        className="flex min-w-0 flex-1 items-center gap-1 text-left"
      >
        <span className="truncate">{label}</span>
        {sort === "asc" && <ArrowUp size={12} className="shrink-0" />}
        {sort === "desc" && <ArrowDown size={12} className="shrink-0" />}
      </button>
      {hidden && (
        <EyeOff
          size={12}
          className="shrink-0 opacity-70"
          aria-label={es.collections.restrictedColumn}
        />
      )}
      {onMenu && (
        <button
          type="button"
          onClick={(event) => onMenu(event.currentTarget.getBoundingClientRect())}
          aria-label={es.collections.columnMenu(label)}
          className="shrink-0 opacity-70 hover:opacity-100"
        >
          <MoreHorizontal size={14} />
        </button>
      )}
      {/* Arrastrar el borde para cambiar el ancho */}
      <span
        aria-hidden
        onPointerDown={onResize}
        className="absolute top-0 right-0 h-full w-1.5 cursor-col-resize hover:bg-[var(--wiki-accent)]"
      />
      {children}
    </span>
  );
}

function AddColumn({
  worldId,
  collectionId,
  run,
}: {
  worldId: string;
  collectionId: string;
  run: Run;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={es.collections.addColumn}
        title={es.collections.addColumn}
        className="opacity-80 hover:opacity-100"
      >
        <Plus size={16} />
      </button>
      {open && (
        <form
          className="border-wiki-border bg-wiki-panel text-wiki-text rounded-wiki absolute top-full right-0 z-40 mt-1 flex w-60 flex-col gap-2 border p-3 text-sm font-normal shadow-lg"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            setOpen(false);
            run(() =>
              addColumn({
                worldId,
                collectionId,
                label: String(form.get("label") ?? ""),
                type: String(form.get("type") ?? "text"),
              }),
            );
          }}
        >
          <input
            name="label"
            required
            autoFocus
            placeholder={es.collections.columnName}
            className={inputClass}
          />
          <select
            name="type"
            defaultValue="text"
            aria-label={es.collections.columnType}
            className={inputClass}
          >
            {propertyTypes.map((type) => (
              <option key={type} value={type}>
                {es.infobox.types[type]}
              </option>
            ))}
          </select>
          <div className="flex gap-2">
            <button
              type="submit"
              className="bg-wiki-accent text-wiki-bg rounded-wiki px-2 py-0.5 text-xs font-bold"
            >
              {es.infobox.add}
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-wiki-muted text-xs"
            >
              {es.infobox.cancel}
            </button>
          </div>
        </form>
      )}
    </>
  );
}

function NewEntry({
  worldId,
  data,
  onError,
}: {
  worldId: string;
  data: CollectionData;
  onError: (error: string | null) => void;
}) {
  const [pending, startTransition] = useTransition();
  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const input = event.currentTarget.elements.namedItem("title") as HTMLInputElement;
        const title = input.value;
        startTransition(async () => {
          const result = await createEntry({
            worldId,
            collectionId: data.id,
            rootPageId: data.rootPageId,
            title,
          });
          if ("error" in result) onError(result.error);
          else {
            onError(null);
            input.value = "";
          }
        });
      }}
    >
      <Plus size={16} className="text-wiki-muted" />
      <input
        name="title"
        required
        maxLength={200}
        placeholder={es.collections.newEntry}
        aria-label={es.collections.newEntry}
        disabled={pending}
        className={`${inputClass} w-72`}
      />
      <span className="text-wiki-muted text-xs">{es.collections.newEntryHint}</span>
    </form>
  );
}
