"use client";

import { useState } from "react";
import type { Calendar } from "@/engines/calendar";
import { es } from "@/i18n/es";
import { readYearFilter, type YearFilter, yearFilter } from "@/lib/calendar/editor";

const text = es.calendar.date;
const field = "border-wiki-border bg-wiki-bg rounded-wiki min-w-0 border px-2 py-1 text-sm";

// El filtro de una columna de fecha: «antes de» o «desde» un año. Se remonta (key) al cambiar de
// columna o de vista.
export function DateFilter({
  calendar,
  label,
  value,
  onChange,
}: {
  calendar: Calendar;
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const { config } = calendar;
  const [filter, setFilter] = useState<YearFilter>(
    () =>
      readYearFilter(calendar, value) ?? {
        op: ">=",
        era: Math.max(0, config.eras.length - 1),
        year: "",
      },
  );
  const edit = (change: Partial<YearFilter>) => {
    const next = { ...filter, ...change };
    setFilter(next);
    onChange(yearFilter(calendar, next));
  };

  return (
    <div
      role="group"
      aria-label={es.collections.filterValue(label)}
      className="flex flex-wrap items-center gap-1"
    >
      <select
        aria-label={text.filterOp}
        value={filter.op}
        onChange={(event) => edit({ op: event.target.value as YearFilter["op"] })}
        className={field}
      >
        <option value="<">{text.before}</option>
        <option value=">=">{text.from}</option>
      </select>
      <input
        type="number"
        step={1}
        aria-label={text.year}
        placeholder={text.year}
        value={filter.year}
        onChange={(event) => edit({ year: event.target.value })}
        className={`${field} w-24`}
      />
      {config.eras.length > 0 && (
        <select
          aria-label={text.era}
          value={filter.era}
          onChange={(event) => edit({ era: Number(event.target.value) })}
          className={field}
        >
          {config.beforeEra && <option value={-1}>{config.beforeEra.name}</option>}
          {config.eras.map((era, index) => (
            <option key={index} value={index}>
              {era.name}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}
