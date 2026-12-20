"use client";

import { MagnifyingGlassIcon } from "@/components/icons/magnifying-glass";
import { useState } from "react";
import { es } from "@/i18n/es";
import {
  type CatalogItem,
  type ItemSort,
  type SheetItem,
  visibleItems,
} from "@/lib/sheets/inventory";
import { Segmented } from "../fold-section";

// Búsqueda, filtros y orden de una lista de objetos. No se recuerdan: al volver, se ve todo.

const input = "border-wiki-border bg-wiki-panel rounded-wiki min-w-0 border px-1.5 text-xs";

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
  // Todo, lo equipado o lo que va en la mochila
  const [where, setWhere] = useState<"all" | "equipped" | "bag">("all");
  const [sort, setSort] = useState<ItemSort>({ column: "name", direction: "asc" });

  const types = union(
    options.types,
    items.flatMap((item) => item.types),
  );
  const rarities = union(
    options.rarities,
    items.flatMap((item) => (item.rarity ? [item.rarity] : [])),
  );
  const chip =
    "bg-wiki-panel text-wiki-muted hover:text-wiki-text aria-pressed:bg-wiki-selected aria-pressed:text-wiki-text rounded-full flex h-[26px] items-center gap-1.5 px-2.5 text-xs font-semibold whitespace-nowrap";

  const bar = (
    <>
      <label className="bg-wiki-panel text-wiki-muted rounded-wiki flex h-[34px] w-full max-w-[280px] min-w-[140px] items-center gap-1.5 px-2.5 pane-sm:w-auto pane-sm:flex-1">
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
      {types.length > 0 && (
        <span
          role="group"
          aria-label={t.filterType}
          className="flex w-full flex-wrap items-center gap-1.5"
        >
          <span className="text-wiki-muted mr-1 text-[10.5px] font-bold tracking-[.08em] uppercase">
            {t.columns.types}
          </span>
          {types.map((option) => {
            const count = items.filter((item) => item.types.includes(option)).length;
            return (
              <button
                key={option}
                type="button"
                aria-pressed={type === option}
                onClick={() => setType(type === option ? null : option)}
                className={chip}
              >
                {option}
                {count > 0 && <span className="opacity-70">{count}</span>}
              </button>
            );
          })}
        </span>
      )}
      <select
        aria-label={t.filterRarity}
        value={rarity ?? ""}
        onChange={(event) => setRarity(event.target.value || null)}
        className={`${input} h-[26px]`}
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
    shown: visibleItems(
      items,
      { search, type, rarity, equippedOnly: where === "equipped" },
      sort,
    ).filter((item) => where !== "bag" || !("equipped" in item) || !item.equipped),
    bar,
    sortable,
  };
}
