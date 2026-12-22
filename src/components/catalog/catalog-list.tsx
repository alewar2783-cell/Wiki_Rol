"use client";

import { SparkleIcon } from "@/components/icons/sparkle";
import Link from "next/link";
import { useRouter } from "@/components/panels/panel-context";
import { type ReactNode, useState, useTransition } from "react";
import { useItemFilters } from "@/components/character-sheet/inventory/item-filters";
import { ItemFacts } from "@/components/character-sheet/inventory/item-facts";
import { es } from "@/i18n/es";
import {
  type CatalogItem,
  type ItemOptionLists,
  openItemHref,
  typeLabels,
} from "@/lib/sheets/inventory";
import { parseNumberInput } from "@/lib/sheets/variables";
import { takeCatalogItem } from "@/server/actions/inventory";

// La lista del catálogo, en su pantalla y en el diálogo de la pestaña Inventario.

const input = "border-wiki-border bg-wiki-bg rounded-wiki min-w-0 border px-1.5 py-0.5 text-sm";

export type SheetChoice = { sheetId: string; label: string };

/**
 * Una copia independiente para una ficha: el jugador la toma para la suya y el GM la entrega a la
 * que elija. `target` es la ficha, o "choose" para elegirla de `sheets`.
 */
export function TakeForm({
  worldSlug,
  item,
  target,
  sheets,
  onDone,
}: {
  worldSlug: string;
  item: Pick<CatalogItem, "id" | "name">;
  target: string;
  sheets: SheetChoice[];
  onDone?: () => void;
}) {
  const t = es.inventory.catalog;
  const router = useRouter();
  const choosing = target === "choose";
  const [sheetId, setSheetId] = useState(sheets[0]?.sheetId ?? "");
  const [quantity, setQuantity] = useState("1");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, startTransition] = useTransition();
  if (choosing && sheets.length === 0) return null;
  return (
    <form
      className="flex flex-wrap items-center justify-end gap-1"
      onSubmit={(event) => {
        event.preventDefault();
        const parsed = parseNumberInput(quantity);
        if (!parsed.ok || parsed.value === null) {
          setError(es.sheets.errors.invalid);
          return;
        }
        const amount = parsed.value;
        setError(null);
        setDone(false);
        startTransition(async () => {
          const outcome = await takeCatalogItem({
            worldSlug,
            sheetId: choosing ? sheetId : target,
            itemId: item.id,
            quantity: amount,
          });
          if (!outcome.ok) {
            setError(outcome.error);
            return;
          }
          setDone(true);
          router.refresh();
          onDone?.();
        });
      }}
    >
      {choosing && (
        <select
          aria-label={t.giveTo(item.name)}
          value={sheetId}
          onChange={(event) => setSheetId(event.target.value)}
          className={`${input} max-w-40`}
        >
          {sheets.map((sheet) => (
            <option key={sheet.sheetId} value={sheet.sheetId}>
              {sheet.label}
            </option>
          ))}
        </select>
      )}
      <input
        aria-label={t.quantityOf(item.name)}
        inputMode="numeric"
        value={quantity}
        onChange={(event) => setQuantity(event.target.value)}
        className={`${input} w-14 text-right tabular-nums`}
      />
      <button
        type="submit"
        disabled={busy}
        aria-label={choosing ? t.giveItem(item.name) : t.takeItem(item.name)}
        className="text-wiki-link text-sm hover:underline disabled:opacity-50"
      >
        {choosing ? t.give : t.take}
      </button>
      {done && (
        <span role="status" className="text-wiki-muted text-xs">
          {t.done}
        </span>
      )}
      {error && (
        <p role="alert" className="text-wiki-danger w-full text-right text-xs">
          {error}
        </p>
      )}
    </form>
  );
}

export function CatalogList({
  items,
  options,
  linked,
  toolbar,
  visibleToggle,
  action,
}: {
  items: CatalogItem[];
  options: ItemOptionLists;
  /** El nombre abre el panel del objeto. */
  linked: boolean;
  toolbar: ReactNode;
  /** El interruptor del GM. */
  visibleToggle: ((item: CatalogItem) => ReactNode) | null;
  /** Tomar o entregar. */
  action: ((item: CatalogItem) => ReactNode) | null;
}) {
  const t = es.inventory;
  const { shown, bar, sortable } = useItemFilters(items, options);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {bar}
        {toolbar && <span className="ml-auto">{toolbar}</span>}
      </div>
      {shown.length === 0 ? (
        <p className="text-wiki-muted text-sm">
          {items.length === 0 ? t.catalog.empty : t.noMatches}
        </p>
      ) : (
        <table className="w-full text-sm">
          <thead className="text-wiki-muted border-wiki-border border-b text-xs">
            <tr>
              {sortable("name", t.columns.name)}
              {sortable("quantity", t.columns.quantity, "hidden pane-md:table-cell")}
              {sortable("uses", t.columns.uses, "hidden pane-md:table-cell")}
              <th
                scope="col"
                className="hidden px-1.5 py-1 text-left font-semibold pane-md:table-cell"
              >
                {t.columns.types}
              </th>
              {sortable("rarity", t.columns.rarity, "hidden pane-md:table-cell")}
              {visibleToggle && (
                <th scope="col" className="px-1.5 py-1 text-left font-semibold">
                  {t.catalog.visible}
                </th>
              )}
              {action && <th scope="col" aria-label={t.catalog.actions} />}
            </tr>
          </thead>
          <tbody>
            {shown.map((item) => (
              <tr key={item.id} data-catalog-item={item.id} className="border-wiki-border border-b">
                <td className="min-w-0 px-1.5 py-1 break-words">
                  {linked ? (
                    <Link
                      href={openItemHref(item.id)}
                      scroll={false}
                      className="text-wiki-link hover:underline"
                    >
                      {item.name}
                    </Link>
                  ) : (
                    item.name
                  )}
                  {item.effects.length > 0 && (
                    <span
                      role="img"
                      aria-label={es.effects.editor.itemMark}
                      title={es.effects.editor.itemMark}
                      className="ml-1"
                    >
                      <SparkleIcon size={14} className="inline align-[-2px]" />
                    </span>
                  )}
                  <ItemFacts item={item} graded={options.graded} className="pane-md:hidden" />
                </td>
                <td className="hidden px-1.5 py-1 tabular-nums pane-md:table-cell">
                  {item.quantity}
                </td>
                <td className="hidden px-1.5 py-1 tabular-nums pane-md:table-cell">{item.uses}</td>
                <td className="hidden px-1.5 py-1 pane-md:table-cell">
                  {typeLabels(item, options.graded).join(", ")}
                </td>
                <td className="hidden px-1.5 py-1 pane-md:table-cell">{item.rarity}</td>
                {visibleToggle && <td className="px-1.5 py-1">{visibleToggle(item)}</td>}
                {action && <td className="px-1.5 py-1">{action(item)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
