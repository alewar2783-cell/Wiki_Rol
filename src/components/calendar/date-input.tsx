"use client";

import { type KeyboardEvent, useRef, useState } from "react";
import { type Calendar, MAX_YEAR } from "@/engines/calendar";
import { es } from "@/i18n/es";
import { commitDate, type DateDraft, dateDraft } from "@/lib/calendar/editor";
import type { DateValue } from "@/lib/infobox/schema";

const text = es.calendar.date;
const field = "border-wiki-border bg-wiki-bg rounded-wiki min-w-0 border px-1 py-0.5 text-sm";

const start = (calendar: Calendar, value: DateValue) => ({
  signature: `${calendar.id}:${value.day}:${value.precision}`,
  sent: value,
  draft: dateDraft(calendar, value),
});

// Escribir una fecha: era, año y, si se quiere, mes y día. Las listas guardan al elegir; los
// números, al salir del campo o con Enter.
export function DateInput({
  calendar,
  value,
  onChange,
  autoFocus = false,
}: {
  calendar: Calendar;
  value: DateValue;
  onChange: (value: DateValue) => void;
  /** Enfoca el año al abrir (la celda de una tabla). */
  autoFocus?: boolean;
}) {
  const [state, setState] = useState(() => start(calendar, value));
  // llegó otro valor guardado: los campos se vuelven a leer de él (sin remontar: no se pierde el foco)
  if (state.signature !== `${calendar.id}:${value.day}:${value.precision}`) {
    setState(start(calendar, value));
  }
  const { draft, sent } = state;
  const box = useRef<HTMLDivElement>(null);
  const { config } = calendar;
  const month = draft.month === "" ? undefined : config.months[Number(draft.month)];

  const edit = (change: Partial<DateDraft>) =>
    setState({ ...state, draft: { ...draft, ...change } });
  const commit = (change: Partial<DateDraft> = {}) => {
    const inputs = box.current?.querySelectorAll<HTMLInputElement>("input:enabled") ?? [];
    const badInput = Array.from(inputs).some((input) => input.validity.badInput);
    const result = commitDate(calendar, { ...draft, ...change }, sent, value, badInput);
    setState({ ...state, draft: result.draft, sent: result.sent });
    if (result.save) onChange(result.save);
  };
  const onEnter = (event: KeyboardEvent) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    commit();
  };

  return (
    <div ref={box} className="flex w-full min-w-0 flex-wrap gap-1">
      {config.eras.length > 0 && (
        <select
          aria-label={text.era}
          value={draft.era}
          onChange={(event) => commit({ era: Number(event.target.value) })}
          onBlur={() => commit()}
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
        autoFocus={autoFocus}
        step={1}
        min={-MAX_YEAR}
        max={MAX_YEAR}
        aria-label={text.year}
        placeholder={text.year}
        value={draft.year}
        onChange={(event) => edit({ year: event.target.value })}
        onBlur={() => commit()}
        onKeyDown={onEnter}
        className={`${field} w-full`}
      />
      <select
        aria-label={text.month}
        value={draft.month}
        onChange={(event) =>
          commit({ month: event.target.value, ...(event.target.value ? {} : { day: "" }) })
        }
        onBlur={() => commit()}
        className={`${field} min-w-20 flex-1`}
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
        className={`${field} w-16 disabled:opacity-50`}
      />
    </div>
  );
}
