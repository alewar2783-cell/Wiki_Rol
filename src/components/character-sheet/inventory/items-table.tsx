"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { es } from "@/i18n/es";
import {
  atLeastZero,
  type ItemSort,
  openItemHref,
  type SheetItem,
  visibleItems,
} from "@/lib/sheets/inventory";
import type { SheetModule } from "@/lib/sheets/variables";
import { createSheetItem } from "@/server/actions/inventory";
import { NumberBox, Stepper } from "../sheet-field";
import { type ModuleContext, ModuleHeader } from "../sheet-module";
import type { ItemChange } from "./item-changes";

// La tabla de objetos: búsqueda, filtros y orden, que no se recuerdan. En el celular son filas con
// lo que se toca durante la partida: nombre, cantidad y casilla.

const input = "border-wiki-border bg-wiki-bg rounded-wiki min-w-0 border px-1.5 py-0.5 text-sm";

function union(listed: readonly string[], present: readonly string[]): string[] {
  return [...new Set([...listed, ...present])].sort((a, b) => a.localeCompare(b, "es"));
}

function NewItemForm({ worldSlug, sheetId }: { worldSlug: string; sheetId: string }) {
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
        <Plus size={14} aria-hidden /> {es.inventory.newItem}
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
          const outcome = await createSheetItem({ worldSlug, sheetId, name });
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
  context,
  change,
  invalid,
  errors,
}: {
  worldSlug: string;
  sheetId: string;
  module: SheetModule;
  items: SheetItem[];
  options: { types: string[]; rarities: string[] };
  context: ModuleContext;
  change: (id: string, patch: ItemChange) => void;
  invalid: (id: string) => void;
  errors: Record<string, string>;
}) {
  const t = es.inventory;
  const { canEdit } = context;
  const [search, setSearch] = useState("");
  const [type, setType] = useState<string | null>(null);
  const [rarity, setRarity] = useState<string | null>(null);
  const [sort, setSort] = useState<ItemSort>({ column: "name", direction: "asc" });

  const types = union(options.types, items.flatMap((item) => item.types));
  const rarities = union(
    options.rarities,
    items.flatMap((item) => (item.rarity ? [item.rarity] : [])),
  );
  const shown = visibleItems(items, { search, type, rarity }, sort);

  const sortable = (column: ItemSort["column"], label: string) => (
    <th
      scope="col"
      aria-sort={
        sort.column === column ? (sort.direction === "asc" ? "ascending" : "descending") : "none"
      }
      className="px-1.5 py-1 text-left font-semibold"
    >
      <button
        type="button"
        onClick={() =>
          setSort({
            column,
            direction: sort.column === column && sort.direction === "asc" ? "desc" : "asc",
          })
        }
        className="hover:underline"
      >
        {label}
      </button>
    </th>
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
      onCommit={(value) => change(item.id, { quantity: atLeastZero(value) })}
      onInvalid={() => invalid(item.id)}
    />
  );
  const name = (item: SheetItem) => (
    <>
      <Link href={openItemHref(item.id)} scroll={false} className="text-wiki-link hover:underline">
        {item.name}
      </Link>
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
        <input
          type="search"
          aria-label={t.search}
          placeholder={t.search}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className={`${input} w-full sm:w-auto`}
        />
        <select
          aria-label={t.filterType}
          value={type ?? ""}
          onChange={(event) => setType(event.target.value || null)}
          className={input}
        >
          <option value="">{t.anyType}</option>
          {types.map((option) => (
            <option key={option}>{option}</option>
          ))}
        </select>
        <select
          aria-label={t.filterRarity}
          value={rarity ?? ""}
          onChange={(event) => setRarity(event.target.value || null)}
          className={input}
        >
          <option value="">{t.anyRarity}</option>
          {rarities.map((option) => (
            <option key={option}>{option}</option>
          ))}
        </select>
        {canEdit && (
          <span className="ml-auto">
            <NewItemForm worldSlug={worldSlug} sheetId={sheetId} />
          </span>
        )}
      </div>

      {shown.length === 0 ? (
        <p className="text-wiki-muted text-sm">{items.length === 0 ? t.noItems : t.noMatches}</p>
      ) : (
        <>
          <table className="hidden w-full text-sm md:table">
            <thead className="text-wiki-muted border-wiki-border border-b text-xs">
              <tr>
                {sortable("equipped", t.columns.equipped)}
                {sortable("name", t.columns.name)}
                {sortable("quantity", t.columns.quantity)}
                {sortable("uses", t.columns.uses)}
                <th scope="col" className="px-1.5 py-1 text-left font-semibold">
                  {t.columns.types}
                </th>
                {sortable("rarity", t.columns.rarity)}
              </tr>
            </thead>
            <tbody>
              {shown.map((item) => (
                <tr
                  key={item.id}
                  data-sheet-item={item.id}
                  className={`border-wiki-border border-b ${item.quantity === 0 ? "opacity-50" : ""}`}
                >
                  <td className="px-1.5 py-1">{equip(item)}</td>
                  <td className="min-w-0 px-1.5 py-1">{name(item)}</td>
                  <td className="px-1.5 py-1 tabular-nums">
                    {canEdit ? quantityBox(item) : item.quantity}
                  </td>
                  <td className="px-1.5 py-1 tabular-nums">
                    {canEdit ? (
                      <NumberBox
                        label={t.usesOf(item.name)}
                        value={item.uses}
                        disabled={false}
                        onCommit={(value) =>
                          change(item.id, { uses: value === null ? null : atLeastZero(value) })
                        }
                        onInvalid={() => invalid(item.id)}
                      />
                    ) : (
                      item.uses
                    )}
                  </td>
                  <td className="px-1.5 py-1">{item.types.join(", ")}</td>
                  <td className="px-1.5 py-1">{item.rarity}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <ul className="flex flex-col md:hidden">
            {shown.map((item) => (
              <li
                key={item.id}
                className={`border-wiki-border flex items-center gap-2 border-b py-1 text-sm ${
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
