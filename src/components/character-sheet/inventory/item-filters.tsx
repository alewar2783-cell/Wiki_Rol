"use client";

import { MagnifyingGlassIcon } from "@/components/icons/magnifying-glass";
import { type ReactNode, useState } from "react";
import { es } from "@/i18n/es";
import { sheetOrder } from "@/i18n/sheet-order";
import {
  type ItemOptionLists,
  type CatalogItem,
  type ItemSort,
  type SheetItem,
  visibleItems,
} from "@/lib/sheets/inventory";
import { filterChip, searchBox } from "../look";
import { Segmented } from "../fold-section";

// Búsqueda, filtros y orden de una lista de objetos. No se recuerdan: al volver, se ve todo.

function union(listed: readonly string[], present: readonly string[]): string[] {
  // En el orden del GM; lo que ya no está en la lista, al final y por abecedario
  const extra = [...present].sort((a, b) => a.localeCompare(b, "es"));
  return [...new Set([...listed, ...extra])];
}

const NO_FILTER = { search: "", type: null, rarity: null, equippedOnly: false };

export function useItemFilters<T extends SheetItem | CatalogItem>(
  items: readonly T[],
  options: ItemOptionLists,
  withEquipped = false,
  /** Más botones, al lado de los filtros. */
  extra: ReactNode = null,
  /** Lo que va dentro de cada encabezado (el asa para cambiar el ancho). */
  grip: ((column: string, label: string) => ReactNode) | null = null,
  /** Los objetos llegan en el orden que armó el jugador: es el que se ve mientras no se toque una columna. */
  ownOrder = false,
) {
  const t = es.inventory;
  const [search, setSearch] = useState("");
  const [type, setType] = useState<string | null>(null);
  const [rarity, setRarity] = useState<string | null>(null);
  // Todo, lo equipado o lo que va en la mochila
  const [where, setWhere] = useState<"all" | "equipped" | "bag">("all");
  // Nulo: el orden de siempre (el propio, si lo hay; si no, por nombre)
  const [chosenSort, setSort] = useState<ItemSort | null>(null);
  const sort: ItemSort = chosenSort ?? {
    column: ownOrder ? "manual" : "name",
    direction: "asc",
  };

  const types = union(
    options.types,
    items.flatMap((item) => item.types),
  );
  const rarities = union(
    options.rarities,
    items.flatMap((item) => (item.rarity ? [item.rarity] : [])),
  );
  const bar = (
    <>
      <label className={`${searchBox} w-full pane-sm:w-auto pane-sm:max-w-60 pane-sm:flex-1`}>
        <MagnifyingGlassIcon size={16} aria-hidden />
        <input
          type="search"
          aria-label={t.search}
          placeholder={t.search}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="text-wiki-text min-w-0 flex-1 border-0 bg-transparent text-sm outline-none"
        />
      </label>
      <select
        aria-label={t.filterRarity}
        value={rarity ?? ""}
        onChange={(event) => setRarity(event.target.value || null)}
        className="border-wiki-glass-line bg-wiki-bg/45 rounded-wiki h-8 min-w-0 border px-2 text-xs font-semibold pointer-coarse:h-11"
      >
        <option value="">{t.anyRarity}</option>
        {rarities.map((option) => (
          <option key={option}>{option}</option>
        ))}
      </select>
      {withEquipped && (
        <Segmented
          small
          label={t.onlyEquipped}
          value={where}
          options={[
            { value: "all", label: t.where.all },
            { value: "equipped", label: t.where.equipped },
            { value: "bag", label: t.where.bag },
          ]}
          onChange={setWhere}
        />
      )}
      {extra}
      {ownOrder && sort.column !== "manual" && (
        <button type="button" onClick={() => setSort(null)} className="btn btn-sm">
          {sheetOrder.mine}
        </button>
      )}
      {types.length > 0 && (
        <span
          role="group"
          aria-label={t.filterType}
          className="flex w-full flex-wrap items-center gap-1"
        >
          <button
            type="button"
            aria-pressed={type === null}
            onClick={() => setType(null)}
            className={filterChip}
          >
            {t.anyType}
          </button>
          {types.map((option) => {
            const count = items.filter((item) => item.types.includes(option)).length;
            return (
              <button
                key={option}
                type="button"
                aria-pressed={type === option}
                onClick={() => setType(type === option ? null : option)}
                className={filterChip}
              >
                {option}
                {count > 0 && <span className="opacity-70">{count}</span>}
              </button>
            );
          })}
        </span>
      )}
    </>
  );

  const sortable = (column: ItemSort["column"], label: string, className = "") => (
    <th
      scope="col"
      aria-sort={
        sort.column === column ? (sort.direction === "asc" ? "ascending" : "descending") : "none"
      }
      className={`relative px-2.5 py-2 text-left font-bold whitespace-nowrap ${className}`}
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
      {grip?.(column, label)}
    </th>
  );

  return {
    shown: visibleItems(
      items,
      { search, type, rarity, equippedOnly: where === "equipped" },
      sort,
      options.rarities,
    ).filter((item) => where !== "bag" || !("equipped" in item) || !item.equipped),
    /** Todos, sin filtros, en el orden de ahora. */
    all: visibleItems(items, NO_FILTER, sort, options.rarities),
    /** Vuelve al orden de siempre, después de elegir una columna. */
    clearSort: () => setSort(null),
    sort,
    bar,
    sortable,
  };
}
