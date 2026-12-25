"use client";

import type { ImageInfo } from "@/server/queries/assets";
import { BackpackIcon } from "@/components/icons/backpack";
import { SparkleIcon } from "@/components/icons/sparkle";
import { PlusIcon } from "@/components/icons/plus";
import Link from "next/link";
import { useRouter } from "@/components/panels/panel-context";
import { useState, useTransition } from "react";
import { es } from "@/i18n/es";
import { useSheetLinks } from "../sheet-links";
import { withoutLinkMarks } from "@/lib/links/text-links";
import {
  atLeastZero,
  type CatalogItem,
  type ItemOptionLists,
  type SheetItem,
  typeLabels,
} from "@/lib/sheets/inventory";
import type { SheetModule } from "@/lib/sheets/variables";
import { createSheetItem, type InventoryOutcome } from "@/server/actions/inventory";
import { NumberBox, Stepper } from "../sheet-field";
import { isArranging, type ModuleContext, PublicToggle } from "../sheet-module";
import { ResetOrder, SortHandle, SortItem, SortList } from "../sortable";
import { orderBy, withOrder } from "@/lib/sheets/arrangement";
import { itemHasEffects } from "../effects/effect-lines-model";
import { useSheetLayout } from "../use-sheet-layout";
import { SectionHeading, Segmented } from "../fold-section";
import { sheetCard } from "../look";
import { ItemTypeIcon } from "./item-type-icon";
import { ItemFacts } from "./item-facts";
import { ColumnGrip, useColumnWidths } from "./column-widths";
import { CatalogDialog } from "./catalog-dialog";
import type { ItemChange } from "./item-changes";
import { useItemFilters } from "./item-filters";
import { shortText } from "@/lib/sheets/equipment";

// La tabla de objetos: búsqueda, filtros y orden, que no se recuerdan. En el celular son filas con
// lo que se toca durante la partida: nombre, cantidad y casilla.

const input = "border-wiki-border bg-wiki-bg rounded-wiki min-w-0 border px-1.5 py-0.5 text-sm";

export function NewItemForm({ create }: { create: (name: string) => Promise<InventoryOutcome> }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn btn-sm btn-primary">
        <PlusIcon size={14} aria-hidden /> {es.inventory.newItem}
      </button>
    );
  }
  return (
    <form
      className="flex flex-wrap items-center gap-1"
      onSubmit={(event) => {
        event.preventDefault();
        setError(null);
        startTransition(async () => {
          const outcome = await create(name);
          if (!outcome.ok) {
            setError(outcome.error);
            return;
          }
          setName("");
          setOpen(false);
          router.refresh();
        });
      }}
    >
      <input
        autoFocus
        aria-label={es.inventory.newItemName}
        placeholder={es.inventory.newItemName}
        value={name}
        onChange={(event) => setName(event.target.value)}
        className={input}
      />
      <button
        type="submit"
        disabled={busy || name.trim() === ""}
        className="text-wiki-link text-sm hover:underline disabled:opacity-50"
      >
        {es.inventory.create}
      </button>
      <button
        type="button"
        onClick={() => setOpen(false)}
        className="text-wiki-muted text-sm hover:underline"
      >
        {es.inventory.cancel}
      </button>
      {error && (
        <p role="alert" className="text-wiki-danger w-full text-xs">
          {error}
        </p>
      )}
    </form>
  );
}

/** Las columnas y su ancho de siempre (la del efecto se lleva lo que sobra). */
const COLUMNS: readonly [string, number | undefined][] = [
  ["equipped", 74],
  ["name", 210],
  ["effect", undefined],
  ["quantity", 72],
  ["uses", 72],
  ["types", 106],
  ["rarity", 98],
];
const plainHead = "relative px-2.5 py-2 text-left font-bold whitespace-nowrap";

export function ItemsTable({
  worldSlug,
  sheetId,
  module,
  items,
  options,
  catalog,
  context,
  change,
  invalid,
  errors,
  images = {},
  allowAdd = true,
}: {
  /** En una lista filtrada no se agregan: lo nuevo no saldría en ella. */
  allowAdd?: boolean;
  worldSlug: string;
  sheetId: string;
  module: SheetModule;
  items: SheetItem[];
  options: ItemOptionLists;
  /** Lo que se puede tomar del catálogo. */
  catalog: CatalogItem[];
  context: ModuleContext;
  change: (id: string, patch: ItemChange) => void;
  invalid: (id: string) => void;
  errors: Record<string, string>;
  /** La imagen de cada objeto que tiene una, por su id. */
  images?: Record<string, ImageInfo>;
}) {
  const t = es.inventory;
  const { canEdit } = context;
  const layout = useSheetLayout(sheetId);
  const compact = layout.compact("items");
  const cell = `truncate px-2.5 ${compact ? "py-[3px]" : "py-2"}`;
  const { widths, resize } = useColumnWidths(sheetId);
  const grip = (column: string, label: string) => (
    <ColumnGrip column={column} label={label} resize={resize} />
  );
  const { arrangement } = context;
  const ownOrder = arrangement?.data.itemOrder ?? [];
  const { shown, all, sort, clearSort, bar, sortable } = useItemFilters(
    // Los objetos llegan por posición (cuándo se sumaron): lo que no está en el orden propio queda al final
    ownOrder.length > 0 ? orderBy(items, ownOrder) : items,
    options,
    true,
    <Segmented
      small
      label={t.rowHeight}
      value={compact ? "compact" : "comfortable"}
      options={[
        { value: "comfortable", label: t.comfortableRows },
        { value: "compact", label: t.compactRows },
      ]}
      onChange={(value) => {
        if ((value === "compact") !== compact) layout.toggleCompact("items");
      }}
    />,
    grip,
    ownOrder.length > 0,
  );
  // El primer arrastre parte de lo que se ve. Con un orden propio, mirando por otra columna no se arrastra
  const onOrder =
    arrangement &&
    isArranging(context) &&
    (sort.column === "manual" || ownOrder.length === 0) &&
    ((ids: string[]) => {
      const every = all.map((item) => item.id);
      arrangement.change((current) => ({
        ...current,
        itemOrder: withOrder(withOrder(current.itemOrder, every), ids),
      }));
      clearSort();
    });
  const sorting = {
    kind: "item" as const,
    ids: shown.map((item) => item.id),
    onOrder: onOrder || null,
  };
  const handle = (item: SheetItem) => <SortHandle kind="item" id={item.id} label={item.name} />;

  const tableWidth = COLUMNS.reduce(
    (sum, [column, width]) => sum + (widths[column] ?? width ?? 120),
    0,
  );

  const equip = (item: SheetItem) => (
    <input
      type="checkbox"
      aria-label={t.equip(item.name)}
      disabled={!canEdit}
      checked={item.equipped}
      onChange={(event) => change(item.id, { equipped: event.target.checked })}
    />
  );
  const quantityBox = (item: SheetItem) => (
    <NumberBox
      label={t.quantityOf(item.name)}
      value={item.quantity}
      disabled={false}
      min={0}
      onCommit={(value) => change(item.id, { quantity: atLeastZero(value) })}
      onInvalid={() => invalid(item.id)}
    />
  );
  const { itemHref } = useSheetLinks();
  const name = (item: SheetItem) => (
    <span className="flex items-center gap-2">
      {images[item.id] ? (
        // URL firmada que caduca en 1 h: next/image no la puede optimizar ni guardar en caché
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={images[item.id]!.thumbUrl}
          alt=""
          className="size-6 shrink-0 rounded-md object-cover"
        />
      ) : (
        <ItemTypeIcon types={item.types} />
      )}
      <span className="min-w-0">
        <Link href={itemHref(item.id)} scroll={false} className="font-bold hover:underline">
          {item.name}
        </Link>
        {itemHasEffects(context.liveLines, item.id) && (
          <span
            role="img"
            aria-label={item.equipped ? es.effects.editor.itemMark : es.effects.editor.itemMarkOff}
            title={item.equipped ? es.effects.editor.itemMark : es.effects.editor.itemMarkOff}
            className={`ml-1 ${item.equipped ? "" : "opacity-30 grayscale"}`}
          >
            <SparkleIcon size={14} className="inline align-[-2px]" />
          </span>
        )}
        {errors[item.id] && (
          <p role="alert" className="text-wiki-danger text-xs">
            {errors[item.id]}
          </p>
        )}
      </span>
    </span>
  );

  return (
    <section aria-label={module.label} className="flex flex-col gap-2.5">
      <SectionHeading
        icon={<BackpackIcon size={20} aria-hidden />}
        count={items.length > 0 ? items.length : undefined}
        actions={
          <>
            {arrangement && isArranging(context) && (
              <ResetOrder area="items" arrangement={arrangement.data} change={arrangement.change} />
            )}
            <PublicToggle module={module} context={context} />
            {canEdit && allowAdd && (
              <>
                <CatalogDialog
                  worldSlug={worldSlug}
                  sheetId={sheetId}
                  items={catalog}
                  options={options}
                />
                <NewItemForm create={(name) => createSheetItem({ worldSlug, sheetId, name })} />
              </>
            )}
          </>
        }
      >
        {module.label}
      </SectionHeading>
      <div className="flex flex-wrap items-center gap-2">{bar}</div>

      {shown.length === 0 ? (
        <p className="text-wiki-muted text-sm">{items.length === 0 ? t.noItems : t.noMatches}</p>
      ) : (
        <>
          <div className={`${sheetCard} hidden overflow-x-auto pane-md:block`}>
            <table className="w-full table-fixed text-[13.5px]" style={{ minWidth: tableWidth }}>
              <colgroup>
                {COLUMNS.map(([column, width]) => (
                  <col key={column} style={{ width: widths[column] ?? width }} />
                ))}
              </colgroup>
              <thead className="text-wiki-muted border-wiki-line border-b text-[11px]">
                <tr>
                  {sortable("equipped", t.columns.equipped)}
                  {sortable("name", t.columns.name)}
                  <th scope="col" className={plainHead}>
                    {t.effectColumn}
                    {grip("effect", t.effectColumn)}
                  </th>
                  {sortable("quantity", t.columns.quantity)}
                  {sortable("uses", t.columns.uses)}
                  <th scope="col" className={plainHead}>
                    {t.columns.types}
                    {grip("types", t.columns.types)}
                  </th>
                  {sortable("rarity", t.columns.rarity)}
                </tr>
              </thead>
              <SortList as="tbody" {...sorting}>
                {shown.map((item) => (
                  <SortItem
                    as="tr"
                    key={item.id}
                    id={item.id}
                    data-sheet-item={item.id}
                    className={`border-wiki-line hover:bg-wiki-hover border-b last:border-b-0 ${item.quantity === 0 ? "opacity-50" : ""}`}
                  >
                    <td className={cell}>{equip(item)}</td>
                    {/* El nombre se lee entero: si no entra, baja de renglón */}
                    <td className={`min-w-0 px-2.5 break-words ${compact ? "py-[3px]" : "py-2"}`}>
                      {onOrder ? (
                        <span className="flex items-center gap-1">
                          {handle(item)}
                          {name(item)}
                        </span>
                      ) : (
                        name(item)
                      )}
                    </td>
                    <td
                      title={withoutLinkMarks(item.description).trim() || undefined}
                      className={`text-wiki-soft ${cell}`}
                    >
                      {item.description.trim() ? shortText(item.description, 60).text : ""}
                    </td>
                    <td className={`${cell} tabular-nums`}>
                      {canEdit ? quantityBox(item) : item.quantity}
                    </td>
                    <td className={`${cell} tabular-nums`}>
                      {canEdit ? (
                        <NumberBox
                          label={t.usesOf(item.name)}
                          value={item.uses}
                          disabled={false}
                          min={0}
                          onCommit={(value) =>
                            change(item.id, { uses: value === null ? null : atLeastZero(value) })
                          }
                          onInvalid={() => invalid(item.id)}
                        />
                      ) : (
                        item.uses
                      )}
                    </td>
                    <td className={cell}>{typeLabels(item, options.graded).join(", ")}</td>
                    <td className={cell}>{item.rarity}</td>
                  </SortItem>
                ))}
              </SortList>
            </table>
          </div>
          <SortList
            as="ul"
            {...sorting}
            className={`${sheetCard} flex flex-col px-3 pane-md:hidden`}
          >
            {shown.map((item) => (
              <SortItem
                as="li"
                key={item.id}
                id={item.id}
                className={`border-wiki-line flex items-center gap-2 border-b last:border-b-0 ${compact ? "py-0.5" : "py-1"} text-sm ${
                  item.quantity === 0 ? "opacity-50" : ""
                }`}
              >
                {onOrder && handle(item)}
                {equip(item)}
                <span className="min-w-0 flex-1">
                  {name(item)}
                  <ItemFacts item={item} graded={options.graded} />
                </span>
                {canEdit ? (
                  <span className="flex items-center gap-1">
                    <Stepper
                      label={item.name}
                      disabled={false}
                      current={item.quantity}
                      step={1}
                      onStep={(value) => change(item.id, { quantity: atLeastZero(value) })}
                    />
                    {quantityBox(item)}
                  </span>
                ) : (
                  <span className="tabular-nums">{item.quantity}</span>
                )}
              </SortItem>
            ))}
          </SortList>
        </>
      )}
    </section>
  );
}
