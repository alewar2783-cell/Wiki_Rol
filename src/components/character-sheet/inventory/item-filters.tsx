"use client";

import { useState } from "react";
import { es } from "@/i18n/es";
import {
  type CatalogItem,
  type ItemSort,
  type SheetItem,
  visibleItems,
} from "@/lib/sheets/inventory";

// Búsqueda, filtros y orden de una lista de objetos. No se recuerdan: al volver, se ve todo.

const input = "border-wiki-border bg-wiki-bg rounded-wiki min-w-0 border px-1.5 py-0.5 text-sm";

function union(listed: readonly string[], present: readonly string[]): string[] {
  return [...new Set([...listed, ...present])].sort((a, b) => a.localeCompare(b, "es"));
}

export function useItemFilters<T extends SheetItem | CatalogItem>(
  items: readonly T[],
  options: { types: string[]; rarities: string[] },
  withEquipped = false,
) {
  const t = es.inventory;
  const [search, setSearch] = useState("");
  const [type, setType] = useState<string | null>(null);
  const [rarity, setRarity] = useState<string | null>(null);
  const [equippedOnly, setEquippedOnly] = useState(false);
  const [sort, setSort] = useState<ItemSort>({ column: "name", direction: "asc" });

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
      <input
        type="search"
        aria-label={t.search}
        placeholder={t.search}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        className={`${input} w-full pane-sm:w-auto`}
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
      {withEquipped && (
        <label className="flex items-center gap-1 text-sm">
          <input
            type="checkbox"
            checked={equippedOnly}
            onChange={(event) => setEquippedOnly(event.target.checked)}
          />
          {t.onlyEquipped}
        </label>
      )}
    </>
  );

  const sortable = (column: ItemSort["column"], label: string, className = "") => (
    <th
      scope="col"
      aria-sort={
        sort.column === column ? (sort.direction === "asc" ? "ascending" : "descending") : "none"
      }
      className={`px-1.5 py-1 text-left font-semibold ${className}`}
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

  return {
    shown: visibleItems(items, { search, type, rarity, equippedOnly }, sort),
    bar,
    sortable,
  };
}
