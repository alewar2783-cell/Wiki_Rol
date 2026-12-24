"use client";

import { ChartBarHorizontalIcon } from "@/components/icons/chart-bar-horizontal";
import { FloppyDiskIcon } from "@/components/icons/floppy-disk";
import { MagnifyingGlassIcon } from "@/components/icons/magnifying-glass";
import { SquaresFourIcon } from "@/components/icons/squares-four";
import { TableIcon } from "@/components/icons/table";
import { TextColumnsIcon } from "@/components/icons/text-columns";
import { TrashIcon } from "@/components/icons/trash";
import { useMemo, useState, useTransition } from "react";
import type { Calendar } from "@/engines/calendar";
import { es } from "@/i18n/es";
import { onTabKeys } from "@/lib/tab-keys";
import { canGroupBy, filterEntries, sortEntries } from "@/lib/collections/table";
import {
  cardSizes,
  configFromState,
  type SavedView,
  stateFromView,
  type ViewKind,
  viewChanged,
  type ViewState,
} from "@/lib/collections/views";
import type { AudienceGroups } from "@/lib/visibility";
import { createView, deleteView, updateView } from "@/server/actions/collections";
import type { ImageInfo } from "@/server/queries/assets";
import type { ExpansionOption } from "@/server/queries/expansions";
import type { CollectionData } from "@/server/queries/collections";
import { CollectionGallery, cardColumnsOf } from "./collection-gallery";
import { CollectionTable } from "./collection-table";
import { CollectionTimeline } from "./collection-timeline";
import { CsvImport } from "./csv-import";
import { DateFilter } from "./date-filter";

const inputClass = "border-wiki-border bg-wiki-bg rounded-wiki min-w-0 border px-2 py-1 text-sm";

const kindIcons = { table: TableIcon, gallery: SquaresFourIcon, timeline: ChartBarHorizontalIcon };
const kinds: [ViewKind, string][] = [
  ["table", es.collections.asTable],
  ["gallery", es.collections.asGallery],
  ["timeline", es.collections.asTimeline],
];

// Una colección vista como tabla, galería o línea de tiempo (DB-07, DB-08, DB-09), con sus vistas guardadas (DB-10).
// Buscar, filtrar, ordenar y agrupar es local (sobre lo que ya filtró la base); el GM puede
// guardar cómo la está mirando como una vista que todos pueden elegir.
export function CollectionView({
  worldId,
  worldSlug,
  data,
  images,
  editing,
  audiences,
  collections,
  initialViewId = null,
  embedded = false,
  expansions = [],
  columnExpansions = {},
  calendars = null,
}: {
  worldId: string;
  worldSlug: string;
  data: CollectionData;
  images: Record<string, ImageInfo>;
  /** El GM (sin "Ver como…"). */
  editing: boolean;
  audiences: AudienceGroups | null;
  collections: { id: string; title: string }[];
  /** La vista con la que empieza (el bloque incrustado guarda cuál). */
  initialViewId?: string | null;
  /** Dentro de otra página (ED-09): más compacta. */
  embedded?: boolean;
  /** Para el GM: expansiones del mundo y de cuál es cada columna (EXP-02). */
  expansions?: ExpansionOption[];
  columnExpansions?: Record<string, string>;
  /** Para el GM: con cuáles se puede crear una columna de fecha (null: no se pudieron leer). */
  calendars?: Calendar[] | null;
}) {
  const [viewId, setViewId] = useState<string | null>(
    data.views.some((view) => view.id === initialViewId) ? initialViewId : null,
  );
  const view = data.views.find((item) => item.id === viewId) ?? null;
  const [state, setState] = useState<ViewState>(() => stateFromView(view));
  const [naming, setNaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const onState = (change: Partial<ViewState>) =>
    setState((current) => ({ ...current, ...change }));

  const choose = (next: SavedView | null) => {
    setViewId(next?.id ?? null);
    setState((current) => ({ ...stateFromView(next), query: current.query }));
  };

  const shownColumns = data.columns.filter((column) => !state.hidden.includes(column.id));
  const entries = useMemo(
    () =>
      sortEntries(
        filterEntries(
          data.entries,
          data.columns,
          state.query,
          state.filter.columnId ? [state.filter] : [],
        ),
        data.columns,
        state.sort,
      ),
    [data.entries, data.columns, state.query, state.filter, state.sort],
  );
  const filterColumn = data.columns.find((column) => column.id === state.filter.columnId);
  const groupable = data.columns.filter(canGroupBy);
  const cardIds = cardColumnsOf(data.columns, state).map((column) => column.id);

  const save = () =>
    startTransition(async () => {
      if (!view) return;
      const result = await updateView(view.id, {
        kind: state.kind,
        config: configFromState(state),
      });
      setError(result.error);
    });
  const saveAs = (name: string) =>
    startTransition(async () => {
      const result = await createView({
        worldId,
        collectionId: data.id,
        name,
        kind: state.kind,
        config: configFromState(state),
      });
      if ("error" in result) setError(result.error);
      else {
        setError(null);
        setNaming(false);
        setViewId(result.id);
      }
    });
  const remove = () => {
    if (!view || !window.confirm(es.collections.deleteView(view.name))) return;
    startTransition(async () => {
      const result = await deleteView(view.id);
      setError(result.error);
      if (!result.error) choose(null);
    });
  };

  return (
    <section
      aria-label={embedded ? data.title : es.collections.table}
      className="flex flex-col gap-3"
    >
      {/* Vistas: "Todas" (sin guardar) y las guardadas por el GM */}
      {(data.views.length > 0 || editing) && (
        <div className="flex flex-wrap items-center gap-1 text-sm">
          <div
            role="tablist"
            aria-label={es.collections.views}
            onKeyDown={onTabKeys}
            className="contents"
          >
            {[null, ...data.views].map((item) => {
              const Icon = kindIcons[item?.kind ?? "table"];
              return (
                <button
                  key={item?.id ?? "all"}
                  type="button"
                  role="tab"
                  aria-selected={(item?.id ?? null) === viewId}
                  onClick={() => choose(item)}
                  className={`rounded-wiki flex items-center gap-1 px-2 py-1 ${
                    (item?.id ?? null) === viewId
                      ? "bg-wiki-panel text-wiki-accent font-bold"
                      : "text-wiki-muted hover:text-wiki-text"
                  }`}
                >
                  <Icon size={12} />
                  {item?.name ?? es.collections.allEntries}
                </button>
              );
            })}
          </div>
          {editing && (
            <span className="ml-auto flex items-center gap-2">
              {view && viewChanged(view, state) && (
                <button
                  type="button"
                  disabled={pending}
                  onClick={save}
                  className="text-wiki-accent flex items-center gap-1 text-xs font-bold"
                >
                  <FloppyDiskIcon size={12} /> {es.collections.saveView}
                </button>
              )}
              {naming ? (
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    const name = new FormData(event.currentTarget).get("name");
                    saveAs(String(name ?? ""));
                  }}
                >
                  <input
                    name="name"
                    autoFocus
                    required
                    maxLength={60}
                    placeholder={es.collections.viewName}
                    aria-label={es.collections.viewName}
                    onKeyDown={(event) => event.key === "Escape" && setNaming(false)}
                    onBlur={(event) => !event.target.value && setNaming(false)}
                    className={`${inputClass} w-44 py-0.5`}
                  />
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => setNaming(true)}
                  className="text-wiki-link text-xs hover:underline"
                >
                  {es.collections.saveAsView}
                </button>
              )}
              {view && (
                <button
                  type="button"
                  onClick={remove}
                  aria-label={es.collections.deleteViewLabel}
                  className="text-wiki-muted hover:text-wiki-danger"
                >
                  <TrashIcon size={12} />
                </button>
              )}
            </span>
          )}
        </div>
      )}

      {/* Barra: buscar, filtrar, agrupar, cómo verla y columnas */}
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative flex min-w-48 flex-1 items-center">
          <MagnifyingGlassIcon size={14} className="text-wiki-muted absolute left-2" />
          <input
            value={state.query}
            onChange={(event) => onState({ query: event.target.value })}
            placeholder={es.collections.searchPlaceholder}
            aria-label={es.collections.searchPlaceholder}
            className={`${inputClass} w-full pl-7`}
          />
        </label>
        <select
          value={state.filter.columnId}
          onChange={(event) => onState({ filter: { columnId: event.target.value, value: "" } })}
          aria-label={es.collections.filterBy}
          className={inputClass}
        >
          <option value="">{es.collections.filterBy}</option>
          {data.columns
            .filter((column) => column.type !== "image")
            .map((column) => (
              <option key={column.id} value={column.id}>
                {column.label}
              </option>
            ))}
        </select>
        {filterColumn?.type === "date" ? (
          filterColumn.calendar ? (
            <DateFilter
              key={`${viewId}:${filterColumn.id}`}
              calendar={filterColumn.calendar}
              label={filterColumn.label}
              value={state.filter.value}
              onChange={(value) => onState({ filter: { ...state.filter, value } })}
            />
          ) : (
            <span className="text-wiki-muted text-sm">
              {filterColumn.calendarError ? es.calendar.date.unavailable : es.calendar.date.deleted}
            </span>
          )
        ) : (
          filterColumn &&
          (filterColumn.type === "select" ||
          filterColumn.type === "multi_select" ||
          filterColumn.type === "checkbox" ? (
            <select
              value={state.filter.value}
              onChange={(event) =>
                onState({ filter: { ...state.filter, value: event.target.value } })
              }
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
              value={state.filter.value}
              onChange={(event) =>
                onState({ filter: { ...state.filter, value: event.target.value } })
              }
              placeholder={
                filterColumn.type === "number" ? es.collections.numberHint : es.collections.contains
              }
              aria-label={es.collections.filterValue(filterColumn.label)}
              className={`${inputClass} w-32`}
            />
          ))
        )}
        {state.kind !== "timeline" && groupable.length > 0 && (
          <select
            value={state.groupBy}
            onChange={(event) => onState({ groupBy: event.target.value })}
            aria-label={es.collections.groupBy}
            className={inputClass}
          >
            <option value="">{es.collections.noGroup}</option>
            {groupable.map((column) => (
              <option key={column.id} value={column.id}>
                {es.collections.groupByColumn(column.label)}
              </option>
            ))}
          </select>
        )}
        <span className="border-wiki-border rounded-wiki flex overflow-hidden border">
          {kinds.map(([kind, label]) => {
            const Icon = kindIcons[kind];
            return (
              <button
                key={kind}
                type="button"
                aria-pressed={state.kind === kind}
                onClick={() => onState({ kind })}
                title={label}
                className={`flex items-center gap-1 px-2 py-1 text-sm ${
                  state.kind === kind ? "bg-wiki-panel text-wiki-accent" : "text-wiki-muted"
                }`}
              >
                <Icon size={14} /> <span className="hidden pane-sm:inline">{label}</span>
              </button>
            );
          })}
        </span>
        {state.kind !== "timeline" && data.columns.length > 0 && (
          <details className="relative">
            <summary className="text-wiki-muted hover:text-wiki-text flex cursor-pointer list-none items-center gap-1 text-sm">
              <TextColumnsIcon size={14} /> {es.collections.columns}
            </summary>
            <div className="border-wiki-border bg-wiki-panel rounded-wiki absolute right-0 z-30 mt-1 flex w-64 flex-col gap-1 border p-3 text-sm shadow-lg">
              {state.kind === "table" ? (
                data.columns.map((column) => (
                  <label key={column.id} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={!state.hidden.includes(column.id)}
                      aria-label={es.collections.showColumn(column.label)}
                      onChange={(event) =>
                        onState({
                          hidden: event.target.checked
                            ? state.hidden.filter((id) => id !== column.id)
                            : [...state.hidden, column.id],
                        })
                      }
                      className="accent-wiki-accent"
                    />
                    {column.label}
                  </label>
                ))
              ) : (
                <>
                  <p className="text-wiki-muted text-xs tracking-wide uppercase">
                    {es.collections.cardProperties}
                  </p>
                  {data.columns
                    .filter((column) => column.type !== "image")
                    .map((column) => (
                      <label key={column.id} className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={cardIds.includes(column.id)}
                          onChange={(event) =>
                            onState({
                              cardColumns: event.target.checked
                                ? [...cardIds, column.id].slice(-3)
                                : cardIds.filter((id) => id !== column.id),
                            })
                          }
                          className="accent-wiki-accent"
                        />
                        {column.label}
                      </label>
                    ))}
                  <label className="mt-2 flex flex-col gap-1">
                    <span className="text-wiki-muted text-xs tracking-wide uppercase">
                      {es.collections.cardSize}
                    </span>
                    <select
                      value={state.cardSize}
                      onChange={(event) =>
                        onState({ cardSize: event.target.value as ViewState["cardSize"] })
                      }
                      className={inputClass}
                    >
                      {cardSizes.map((size) => (
                        <option key={size} value={size}>
                          {es.collections.cardSizes[size]}
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              )}
            </div>
          </details>
        )}
        {editing && !embedded && (
          <CsvImport
            worldSlug={worldSlug}
            collectionId={data.id}
            collectionTitle={data.title}
            columns={data.columns}
            entries={data.entries}
          />
        )}
        <span className="text-wiki-muted text-sm" aria-live="polite">
          {entries.length === data.entries.length
            ? es.collections.entryCount(data.entries.length)
            : es.collections.shownOf(entries.length, data.entries.length)}
        </span>
      </div>

      {state.kind === "timeline" ? (
        <CollectionTimeline
          worldSlug={worldSlug}
          columns={data.columns}
          entries={entries}
          total={data.entries.length}
          dateColumn={state.dateColumn}
          onDateColumn={(dateColumn) => onState({ dateColumn })}
        />
      ) : state.kind === "gallery" ? (
        <CollectionGallery
          worldSlug={worldSlug}
          columns={data.columns}
          entries={entries}
          state={state}
          images={images}
          editing={editing}
        />
      ) : (
        <CollectionTable
          worldId={worldId}
          worldSlug={worldSlug}
          data={data}
          columns={shownColumns}
          entries={entries}
          state={state}
          onState={onState}
          images={images}
          editing={editing}
          audiences={audiences}
          collections={collections}
          embedded={embedded}
          expansions={expansions}
          columnExpansions={columnExpansions}
          calendars={calendars}
        />
      )}
      {error && <p className="text-wiki-danger text-sm">{error}</p>}
    </section>
  );
}
