"use client";

import { CaretLeftIcon } from "@/components/icons/caret-left";
import { CaretRightIcon } from "@/components/icons/caret-right";
import { type FormEvent, useState } from "react";
import {
  type Calendar,
  formatDate,
  MAX_YEAR,
  moonPhase,
  toDate,
  toDay,
  weekdayOf,
} from "@/engines/calendar";
import { es } from "@/i18n/es";
import { dateFromInput, jumpYear, shiftMonth } from "@/lib/calendar/editor";
import { MonthView } from "./month-view";
import { MoonIcon } from "./moon-icon";

const text = es.calendar.screen;
const field = "border-wiki-border bg-wiki-canvas rounded-wiki min-w-0 border px-2 py-1 text-sm";
const button =
  "border-wiki-border hover:bg-wiki-hover rounded-wiki border px-3 py-1 text-sm disabled:opacity-50";

// La pantalla «Calendario»: elegir calendario, moverse por los meses y ver el detalle de un día.
export function CalendarScreen({ calendars }: { calendars: Calendar[] }) {
  const fallback = calendars.find((one) => one.isDefault) ?? calendars[0];
  const [calendarId, setCalendarId] = useState(fallback?.id);
  const [view, setView] = useState({ year: 1, month: 0 });
  const [selected, setSelected] = useState<number | null>(null);
  const [jump, setJump] = useState<{ era: number; year: string; month: number } | null>(null);

  const calendar = calendars.find((one) => one.id === calendarId) ?? fallback;
  if (!calendar) return null;
  const { config } = calendar;
  const { year } = view;
  // si se editó el calendario, puede tener menos meses que antes
  const month = Math.min(view.month, config.months.length - 1);
  const previous = shiftMonth(config.months.length, year, month, -1);
  const next = shiftMonth(config.months.length, year, month, 1);

  const change = (id: string) => {
    const other = calendars.find((one) => one.id === id);
    if (!other) return;
    // los calendarios comparten el número de día: se queda en el mismo momento
    const date = toDate(other, toDay(calendar, { year, month, day: 1 }));
    setView({ year: Math.min(MAX_YEAR, Math.max(-MAX_YEAR, date.year)), month: date.month });
    setCalendarId(id);
    setSelected(null);
    setJump(null);
  };

  const openJump = () => setJump(jump ? null : { ...jumpYear(config, year), month });

  const show = (target: { year: number; month: number }) => {
    setView(target);
    setSelected(null);
  };

  const go = (event: FormEvent) => {
    event.preventDefault();
    if (!jump) return;
    const target = dateFromInput(config, jump.era, jump.year, jump.month);
    if (!target) return;
    show(target);
    setJump(null);
  };

  const weekday = selected === null ? null : weekdayOf(calendar, selected);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex min-w-0 items-center gap-2 text-sm">
          {text.picker}
          <select
            value={calendar.id}
            onChange={(event) => change(event.target.value)}
            className={field}
          >
            {calendars.map((one) => (
              <option key={one.id} value={one.id}>
                {one.name}
              </option>
            ))}
          </select>
        </label>
        <button type="button" aria-expanded={jump !== null} onClick={openJump} className={button}>
          {text.goTo}
        </button>
      </div>

      {jump && (
        <form onSubmit={go} className="flex flex-wrap items-end gap-2 text-sm">
          {config.eras.length > 0 && (
            <label className="flex flex-col gap-1">
              {text.era}
              <select
                value={jump.era}
                onChange={(event) => setJump({ ...jump, era: Number(event.target.value) })}
                className={field}
              >
                {config.beforeEra && <option value={-1}>{config.beforeEra.name}</option>}
                {config.eras.map((era, index) => (
                  <option key={index} value={index}>
                    {era.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="flex flex-col gap-1">
            {text.year}
            <input
              type="number"
              step={1}
              min={-MAX_YEAR}
              max={MAX_YEAR}
              required
              value={jump.year}
              onChange={(event) => setJump({ ...jump, year: event.target.value })}
              className={`${field} w-28`}
            />
          </label>
          <label className="flex flex-col gap-1">
            {text.month}
            <select
              value={jump.month}
              onChange={(event) => setJump({ ...jump, month: Number(event.target.value) })}
              className={field}
            >
              {config.months.map((one, index) => (
                <option key={index} value={index}>
                  {one.name}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className={button}>
            {text.go}
          </button>
        </form>
      )}

      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          aria-label={text.previous}
          disabled={!previous}
          onClick={() => previous && show(previous)}
          className={button}
        >
          <CaretLeftIcon size={16} />
        </button>
        <h2 aria-live="polite" className="text-center font-bold">
          {`${config.months[month]?.name} · ${formatDate(calendar, toDay(calendar, { year, month, day: 1 }), "year")}`}
        </h2>
        <button
          type="button"
          aria-label={text.next}
          disabled={!next}
          onClick={() => next && show(next)}
          className={button}
        >
          <CaretRightIcon size={16} />
        </button>
      </div>

      <MonthView
        calendar={calendar}
        year={year}
        month={month}
        selectedDay={selected}
        onSelect={setSelected}
      />

      {selected !== null && (
        <section
          aria-live="polite"
          className="border-wiki-border bg-wiki-panel rounded-wiki wiki-surface flex flex-col gap-2 border p-4"
        >
          <h3 className="font-bold">
            {weekday !== null && `${config.weekdays[weekday]}, `}
            {formatDate(calendar, selected, "day")}
          </h3>
          {calendar.moons.length === 0 ? (
            <p className="text-wiki-muted text-sm">{text.noMoons}</p>
          ) : (
            <ul className="flex flex-col gap-1 text-sm">
              {calendar.moons.map((moon) => (
                <li key={moon.id} className="flex items-center gap-2">
                  <MoonIcon moon={moon} day={selected} size={20} />
                  {text.moonPhase(moon.name, moonPhase(moon, selected).name)}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
