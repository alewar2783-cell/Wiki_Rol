"use client";

import { type KeyboardEvent, useState } from "react";
import { type Calendar, MAX_YEAR } from "@/engines/calendar";
import { es } from "@/i18n/es";
import { type DateDraft, dateDraft, dateValue } from "@/lib/calendar/editor";
import type { DateValue } from "@/lib/infobox/schema";

const text = es.calendar.date;
const field = "border-wiki-border bg-wiki-bg rounded-wiki min-w-0 border px-1 py-0.5 text-sm";

const start = (calendar: Calendar, value: DateValue) => ({
  signature: `${calendar.id}:${value.day}:${value.precision}`,
  saved: value,
  draft: dateDraft(calendar, value),
});

// Escribir una fecha: era, año y, si se quiere, mes y día. Las listas guardan al elegir; los
// números, al salir del campo o con Enter.
export function DateInput({
  calendar,
  value,
  onChange,
}: {
  calendar: Calendar;
  value: DateValue;
  onChange: (value: DateValue) => void;
}) {
  const [state, setState] = useState(() => start(calendar, value));
  // llegó otro valor guardado: los campos se vuelven a leer de él (sin remontar: no se pierde el foco)
  if (state.signature !== `${calendar.id}:${value.day}:${value.precision}`) {
    setState(start(calendar, value));
  }
  const { draft, saved } = state;
  const { config } = calendar;
  const month = draft.month === "" ? undefined : config.months[Number(draft.month)];

  const edit = (change: Partial<DateDraft>) =>
    setState({ ...state, draft: { ...draft, ...change } });
  const commit = (change: Partial<DateDraft> = {}) => {
    const written = { ...draft, ...change };
    const next = dateValue(calendar, written);
    // sin fecha antes y después (o un número a medias): se queda lo escrito
    if (!next || (next.day === null && saved.day === null)) {
      setState({ ...state, draft: written });
      return;
    }
    // los campos muestran lo que queda tras recortar
    setState({ ...state, saved: next, draft: dateDraft(calendar, next) });
    if (next.day !== saved.day || next.precision !== saved.precision) onChange(next);
  };
  const onEnter = (event: KeyboardEvent) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    commit();
  };

  return (
    <div className="flex min-w-0 flex-wrap gap-1">
      {config.eras.length > 0 && (
        <select
          aria-label={text.era}
          value={draft.era}
          onChange={(event) => commit({ era: Number(event.target.value) })}
          className={`${field} w-full`}
        >
          {config.beforeEra && <option value={-1}>{config.beforeEra.name}</option>}
          {config.eras.map((era, index) => (
            <option key={index} value={index}>
              {era.name}
            </option>
          ))}
        </select>
      )}
      <input
        type="number"
        step={1}
        min={-MAX_YEAR}
        max={MAX_YEAR}
        aria-label={text.year}
        placeholder={text.year}
        value={draft.year}
        onChange={(event) => edit({ year: event.target.value })}
        onBlur={() => commit()}
        onKeyDown={onEnter}
        className={`${field} w-16 flex-1`}
      />
      <select
        aria-label={text.month}
        value={draft.month}
        onChange={(event) =>
          commit({ month: event.target.value, ...(event.target.value ? {} : { day: "" }) })
        }
        className={`${field} w-24 flex-1`}
      >
        <option value="">{`${text.month} ${text.none}`}</option>
        {config.months.map((one, index) => (
          <option key={index} value={index}>
            {one.name}
          </option>
        ))}
      </select>
      <input
        type="number"
        step={1}
        min={1}
        max={month?.days}
        disabled={!month}
        aria-label={text.day}
        placeholder={text.day}
        value={draft.day}
        onChange={(event) => edit({ day: event.target.value })}
        onBlur={() => commit()}
        onKeyDown={onEnter}
        className={`${field} w-14 disabled:opacity-50`}
      />
    </div>
  );
}
