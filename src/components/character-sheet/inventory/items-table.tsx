"use client";

import type { ImageInfo } from "@/server/queries/assets";
import { SparkleIcon } from "@/components/icons/sparkle";
import { PlusIcon } from "@/components/icons/plus";
import Link from "next/link";
import { useRouter } from "@/components/panels/panel-context";
import { useState, useTransition } from "react";
import { es } from "@/i18n/es";
import {
  atLeastZero,
  type CatalogItem,
  openItemHref,
  type SheetItem,
} from "@/lib/sheets/inventory";
import type { SheetModule } from "@/lib/sheets/variables";
import { createSheetItem, type InventoryOutcome } from "@/server/actions/inventory";
import { NumberBox, Stepper } from "../sheet-field";
import { type ModuleContext, ModuleHeader } from "../sheet-module";
import { itemHasEffects } from "../effects/effect-lines-model";
import { useSheetLayout } from "../use-sheet-layout";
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
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-wiki-link flex items-center gap-1 text-sm hover:underline"
      >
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
}: {
  worldSlug: string;
  sheetId: string;
  module: SheetModule;
  items: SheetItem[];
  options: { types: string[]; rarities: string[] };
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
  const { shown, bar, sortable } = useItemFilters(items, options, true);
  const layout = useSheetLayout(sheetId);
  const compact = layout.compact("items");
  const cell = compact ? "px-2.5 py-1" : "px-2.5 py-2";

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
  const name = (item: SheetItem) => (
    <>
      {images[item.id] && (
        // URL firmada que caduca en 1 h: next/image no la puede optimizar ni guardar en caché
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={images[item.id]!.thumbUrl}
          alt=""
          className="mr-1.5 inline-block size-6 rounded-md object-cover align-middle"
        />
      )}
      <Link href={openItemHref(item.id)} scroll={false} className="text-wiki-link hover:underline">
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
    </>
  );

  return (
    <section aria-label={module.label} className="flex flex-col gap-2">
      <ModuleHeader module={module} context={context} />
      <div className="flex flex-wrap items-center gap-2">
        {bar}
        <button
          type="button"
          aria-pressed={compact}
          onClick={() => layout.toggleCompact("items")}
          className="bg-wiki-panel hover:bg-wiki-hover aria-pressed:bg-wiki-selected rounded-wiki h-[26px] px-2.5 text-xs font-semibold"
        >
          {compact ? t.comfortableRows : t.compactRows}
        </button>
        {canEdit && (
          <span className="ml-auto flex flex-wrap items-center gap-3">
            <NewItemForm create={(name) => createSheetItem({ worldSlug, sheetId, name })} />
            <CatalogDialog
              worldSlug={worldSlug}
              sheetId={sheetId}
              items={catalog}
              options={options}
            />
          </span>
        )}
      </div>

      {shown.length === 0 ? (
        <p className="text-wiki-muted text-sm">{items.length === 0 ? t.noItems : t.noMatches}</p>
      ) : (
        <>
          <div className="bg-wiki-canvas hidden overflow-x-auto rounded-[var(--wiki-radius-panel)] pane-md:block">
            <table className="w-full text-[13.5px]">
              <thead className="text-wiki-muted border-wiki-hover border-b text-[11px] tracking-[.08em] uppercase">
                <tr>
                  {sortable("equipped", t.columns.equipped)}
                  {sortable("name", t.columns.name)}
                  {sortable("quantity", t.columns.quantity)}
                  {sortable("uses", t.columns.uses)}
                  <th scope="col" className="px-1.5 py-1 text-left font-semibold">
                    {t.columns.types}
                  </th>
                  {sortable("rarity", t.columns.rarity)}
                  <th scope="col" className="px-1.5 py-1 text-left font-semibold">
                    {t.effectColumn}
                  </th>
                </tr>
              </thead>
              <tbody>
                {shown.map((item) => (
                  <tr
                    key={item.id}
                    data-sheet-item={item.id}
                    className={`border-wiki-hover hover:bg-wiki-hover border-b last:border-b-0 ${item.quantity === 0 ? "opacity-50" : ""}`}
                  >
                    <td className={cell}>{equip(item)}</td>
                    <td className={`min-w-0 ${cell}`}>{name(item)}</td>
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
                    <td className={cell}>{item.types.join(", ")}</td>
                    <td className={cell}>{item.rarity}</td>
                    <td className={`text-wiki-success ${cell}`}>
                      {item.description.trim() ? shortText(item.description, 60).text : ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="bg-wiki-canvas flex flex-col rounded-[var(--wiki-radius-panel)] px-2.5 pane-md:hidden">
            {shown.map((item) => (
              <li
                key={item.id}
                className={`border-wiki-hover flex items-center gap-2 border-b last:border-b-0 ${compact ? "py-0.5" : "py-1"} text-sm ${
                  item.quantity === 0 ? "opacity-50" : ""
                }`}
              >
                {equip(item)}
                <span className="min-w-0 flex-1">{name(item)}</span>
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
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
