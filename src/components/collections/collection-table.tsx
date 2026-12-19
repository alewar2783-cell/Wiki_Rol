"use client";

import { ArrowDownIcon } from "@/components/icons/arrow-down";
import { ArrowUpIcon } from "@/components/icons/arrow-up";
import { DotsThreeIcon } from "@/components/icons/dots-three";
import { EyeIcon } from "@/components/icons/eye";
import { EyeSlashIcon } from "@/components/icons/eye-slash";
import { FileTextIcon } from "@/components/icons/file-text";
import { LockSimpleIcon } from "@/components/icons/lock-simple";
import { PlusIcon } from "@/components/icons/plus";
import { PuzzlePieceIcon } from "@/components/icons/puzzle-piece";
import { WarningIcon } from "@/components/icons/warning";
import Link from "next/link";
import { useCallback, useMemo, useRef, useState, useTransition } from "react";
import type { Calendar } from "@/engines/calendar";
import { es } from "@/i18n/es";
import { type Column, type Entry, groupEntries } from "@/lib/collections/table";
import type { ViewState } from "@/lib/collections/views";
import { propertyTypes } from "@/lib/infobox/schema";
import type { AudienceGroups } from "@/lib/visibility";
import { addColumn, createEntry, setEntriesVisibility } from "@/server/actions/collections";
import { setPropertyValue } from "@/server/actions/infobox";
import type { FormState } from "@/server/actions/worlds";
import type { ImageInfo } from "@/server/queries/assets";
import type { CollectionData } from "@/server/queries/collections";
import type { ExpansionOption } from "@/server/queries/expansions";
import { BulkBar } from "./bulk-bar";
import { ColumnMenu } from "./column-menu";
import { CellDisplay, CellEditor, editableInCell } from "./table-cell";
import { useVirtualRows } from "./use-virtual-rows";
import { pageHref } from "@/lib/page-path";
import { PageIconView } from "@/components/pages/page-icon-view";
import { hasPageIcon } from "@/lib/theme/page-icon";

const ROW_HEIGHT = 36;
const TITLE_WIDTH = 240;
const DEFAULT_WIDTH = 160;
const MIN_WIDTH = 60;

type Run = (action: () => Promise<FormState>) => void;
type Row =
  { kind: "group"; key: string; label: string; count: number } | { kind: "entry"; entry: Entry };

const inputClass = "border-wiki-border bg-wiki-bg rounded-wiki min-w-0 border px-2 py-1 text-sm";

// Vista Tabla de una colección (DB-07). Llega ya filtrada por la base: el jugador solo recibe
// las filas y columnas que puede ver. Las entradas llegan ya buscadas, filtradas y ordenadas
// (CollectionView); aquí se agrupan y se dibujan. El GM además edita celdas, columnas y varias
// filas a la vez.
export function CollectionTable({
  worldId,
  worldSlug,
  data,
  columns,
  entries,
  state,
  onState,
  images,
  editing,
  audiences,
  collections,
  embedded = false,
  expansions = [],
  columnExpansions = {},
  calendars = null,
}: {
  worldId: string;
  worldSlug: string;
  data: CollectionData;
  /** Las columnas que se muestran (sin las escondidas en esta vista). */
  columns: Column[];
  /** Las entradas que pasan la búsqueda y los filtros, ya ordenadas. */
  entries: Entry[];
  state: ViewState;
  onState: (change: Partial<ViewState>) => void;
  images: Record<string, ImageInfo>;
  /** El GM (sin "Ver como…"). */
  editing: boolean;
  audiences: AudienceGroups | null;
  collections: { id: string; title: string }[];
  /** Dentro de otra página: la caja es más baja. */
  embedded?: boolean;
  expansions?: ExpansionOption[];
  columnExpansions?: Record<string, string>;
  calendars?: Calendar[] | null;
}) {
  const { sort, widths } = state;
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

  const sorted = entries;
  const groupColumn = columns.find((column) => column.id === state.groupBy);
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
    onState({
      sort: sort?.by !== by ? { by, dir: "asc" } : sort.dir === "asc" ? { by, dir: "desc" } : null,
    });
  const resize = (id: string) => (event: React.PointerEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const startWidth = widthOf(id);
    const onMove = (move: PointerEvent) =>
      onState({
        widths: { ...widths, [id]: Math.max(MIN_WIDTH, startWidth + move.clientX - startX) },
      });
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
  const allShownSelected = sorted.length > 0 && sorted.every((entry) => selected.has(entry.id));

  return (
    <div className="flex flex-col gap-3">
      {editing && selected.size > 0 && (
        <BulkBar
          worldId={worldId}
          columns={data.columns}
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
        className={`border-wiki-border bg-wiki-panel rounded-wiki wiki-surface relative overflow-auto border ${embedded ? "max-h-96" : "max-h-[70vh]"} ${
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
                    columns={data.columns}
                    audiences={audiences}
                    collections={collections}
                    expansions={expansions}
                    expansionId={columnExpansions[column.id] ?? null}
                    run={run}
                    onClose={closeMenu}
                  />
                )}
              </HeaderCell>
            ))}
            {editing && (
              <span role="columnheader" className="relative flex items-center justify-center">
                <AddColumn
                  worldId={worldId}
                  collectionId={data.id}
                  calendars={calendars}
                  run={run}
                />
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
                      {hasPageIcon(entry.icon) ? (
                        <PageIconView icon={entry.icon} worldSlug={worldSlug} />
                      ) : (
                        <FileTextIcon size={14} className="text-wiki-muted shrink-0" />
                      )}
                      <Link
                        href={pageHref(worldSlug, entry.id, entry.title)}
                        data-mention-id={entry.id}
                        className="text-wiki-link min-w-0 truncate hover:underline"
                      >
                        {entry.title}
                      </Link>
                      {entry.visibility === "gm" && (
                        <LockSimpleIcon
                          size={12}
                          className="shrink-0 text-[var(--vis-gm)]"
                          aria-label={es.pages.badgeGm}
                        />
                      )}
                      {entry.visibility === "custom" && (
                        <EyeIcon
                          size={12}
                          className="shrink-0 text-[var(--vis-custom)]"
                          aria-label={es.pages.badgeCustom}
                        />
                      )}
                      {entry.expansion && (
                        <PuzzlePieceIcon
                          size={12}
                          className="text-wiki-accent shrink-0"
                          aria-label={es.expansions.badge(entry.expansion)}
                        />
                      )}
                      {!entry.knownByActive && (
                        <WarningIcon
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
                              entry={entry}
                            />
                          </span>
                          {hiddenCell && (
                            <LockSimpleIcon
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
    </div>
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
        {sort === "asc" && <ArrowUpIcon size={12} className="shrink-0" />}
        {sort === "desc" && <ArrowDownIcon size={12} className="shrink-0" />}
      </button>
      {hidden && (
        <EyeSlashIcon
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
          <DotsThreeIcon size={14} />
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
  calendars,
  run,
}: {
  worldId: string;
  collectionId: string;
  calendars: Calendar[] | null;
  run: Run;
}) {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState("text");
  const hasCalendars = !!calendars?.length;
  const defaultCalendar = calendars?.find((one) => one.isDefault) ?? calendars?.[0];
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setType("text");
          setOpen((value) => !value);
        }}
        aria-label={es.collections.addColumn}
        title={es.collections.addColumn}
        className="opacity-80 hover:opacity-100"
      >
        <PlusIcon size={16} />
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
                calendarId: String(form.get("calendar") ?? ""),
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
            value={type}
            onChange={(event) => setType(event.target.value)}
            aria-label={es.collections.columnType}
            className={inputClass}
          >
            {propertyTypes.map((one) => (
              <option key={one} value={one} disabled={one === "date" && !hasCalendars}>
                {es.infobox.types[one]}
                {one === "date" &&
                  !hasCalendars &&
                  ` — ${calendars ? es.calendar.date.needCalendar : es.calendar.date.unreadable}`}
              </option>
            ))}
          </select>
          {type === "date" && (
            <select
              name="calendar"
              defaultValue={defaultCalendar?.id}
              aria-label={es.calendar.date.calendar}
              className={inputClass}
            >
              {calendars?.map((one) => (
                <option key={one.id} value={one.id}>
                  {one.isDefault ? es.calendar.date.defaultCalendar(one.name) : one.name}
                </option>
              ))}
            </select>
          )}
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
      <PlusIcon size={16} className="text-wiki-muted" />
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
