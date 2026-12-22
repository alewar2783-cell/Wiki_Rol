"use client";

import { CaretLeftIcon } from "@/components/icons/caret-left";
import { CaretRightIcon } from "@/components/icons/caret-right";
import { EyeSlashIcon } from "@/components/icons/eye-slash";
import Link from "next/link";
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
import { type CalendarEvent, eventsBetween, type Today } from "@/lib/calendar/day-events";
import { MonthView } from "./month-view";
import { MoonIcon } from "./moon-icon";

const text = es.calendar.screen;
const field =
  "border-wiki-glass-line-strong bg-wiki-canvas rounded-wiki h-11 min-w-0 border px-2 text-sm md:h-9";
const arrow =
  "text-wiki-muted hover:bg-wiki-hover hover:text-wiki-text rounded-wiki grid size-11 shrink-0 place-items-center disabled:opacity-30 md:size-9";

// al elegir un día, su detalle se trae a la vista (el mes puede ocupar todo el alto)
const reveal = (node: HTMLElement | null) => node?.scrollIntoView({ block: "nearest" });

const NO_EVENTS: CalendarEvent[] = [];
const NO_TODAYS: Today[] = [];

// La pantalla «Calendario»: elegir calendario, moverse por los meses y ver qué pasa cada día.
export function CalendarScreen({
  worldSlug,
  calendars,
  events = NO_EVENTS,
  todays = NO_TODAYS,
  startDay = null,
}: {
  worldSlug: string;
  calendars: Calendar[];
  /** Los eventos de las líneas de tiempo que ve quien mira. */
  events?: CalendarEvent[];
  /** El «hoy» de cada partida que ve quien mira. */
  todays?: Today[];
  /** Con qué día se abre; sin él, en el primer mes del año 1. */
  startDay?: number | null;
}) {
  const fallback = calendars.find((one) => one.isDefault) ?? calendars[0];
  const [calendarId, setCalendarId] = useState(fallback?.id);
  const [view, setView] = useState(() =>
    fallback && startDay !== null ? monthOf(fallback, startDay) : { year: 1, month: 0 },
  );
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
    setView(monthOf(other, toDay(calendar, { year, month, day: 1 })));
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

  const firstDay = toDay(calendar, { year, month, day: 1 });
  const inMonth = eventsBetween(events, firstDay, firstDay + (config.months[month]?.days ?? 1) - 1);
  const exact = inMonth.filter((event) => !event.loose);
  // de estos se sabe el mes o el año: van arriba, no en un día
  const loose = inMonth.filter((event) => event.loose);
  const own = selected === null ? [] : eventsBetween(exact, selected, selected);
  const now = todays.filter((today) => today.day === selected);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-display text-wiki-title text-3xl font-bold">{text.title}</h1>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <label className="flex min-w-0 items-center">
            <span className="sr-only">{text.picker}</span>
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
          {startDay !== null && (
            <button
              type="button"
              onClick={() => {
                show(monthOf(calendar, startDay));
                setSelected(startDay);
              }}
              className="btn"
            >
              {text.today}
            </button>
          )}
          <button type="button" aria-expanded={jump !== null} onClick={openJump} className="btn">
            {text.goTo}
          </button>
        </div>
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
          <button type="submit" className="btn">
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
          className={arrow}
        >
          <CaretLeftIcon size={16} />
        </button>
        <h2 aria-live="polite" className="text-center text-[17px] font-bold">
          {`${config.months[month]?.name} · ${formatDate(calendar, toDay(calendar, { year, month, day: 1 }), "year")}`}
        </h2>
        <button
          type="button"
          aria-label={text.next}
          disabled={!next}
          onClick={() => next && show(next)}
          className={arrow}
        >
          <CaretRightIcon size={16} />
        </button>
      </div>

      {loose.length > 0 && (
        <p className="text-wiki-muted flex flex-wrap items-center gap-1.5 text-xs">
          <span className="t-label">{text.period}</span>
          {loose.map((event) => (
            <EventLink key={event.id} event={event} worldSlug={worldSlug} />
          ))}
        </p>
      )}

      <MonthView
        calendar={calendar}
        year={year}
        month={month}
        selectedDay={selected}
        onSelect={setSelected}
        events={exact}
        todays={todays}
        tall
      />

      {selected !== null && (
        <section
          key={selected}
          ref={reveal}
          aria-live="polite"
          className="wiki-glass flex scroll-my-4 flex-col gap-2.5 p-4"
        >
          <h3 className="font-display text-wiki-title text-lg font-bold">
            {weekday !== null && `${config.weekdays[weekday]}, `}
            {formatDate(calendar, selected, "day")}
          </h3>
          {now.map((today) => (
            <p key={today.id} className="text-wiki-accent text-sm font-bold">
              {es.timeline.scope.today(today.name)}
            </p>
          ))}
          {own.length > 0 && (
            <ul aria-label={text.dayEvents} className="flex flex-wrap gap-1.5 text-sm">
              {own.map((event) => (
                <li key={event.id} className="max-w-full">
                  <EventLink event={event} worldSlug={worldSlug} />
                </li>
              ))}
            </ul>
          )}
          {calendar.moons.length === 0 ? (
            <p className="text-wiki-muted text-sm">{text.noMoons}</p>
          ) : (
            <ul className="flex flex-col gap-1 text-sm">
              {calendar.moons.map((moon) => (
                <li key={moon.id} className="flex items-center gap-2">
                  <MoonIcon moon={moon} day={selected} size={20} />
                  {text.moonPhase(moon.name, moonPhase(moon, selected).name)}
                  {moon.secret && (
                    <span className="text-wiki-gm flex items-center gap-1 text-xs">
                      <EyeSlashIcon size={13} />
                      {text.secretMoon}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

/** El mes en que cae un día, dentro de los años que se pueden mostrar. */
function monthOf(calendar: Calendar, day: number) {
  const { year, month } = toDate(calendar, day);
  return { year: Math.min(MAX_YEAR, Math.max(-MAX_YEAR, year)), month };
}

/** Un evento, que se abre en su línea de tiempo. */
function EventLink({ event, worldSlug }: { event: CalendarEvent; worldSlug: string }) {
  return (
    <Link
      href={`/w/${worldSlug}/linea?linea=${event.timelineId}`}
      title={text.openLine}
      className={`inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-lg border px-2.5 text-[13px] font-bold md:min-h-7 ${
        event.hidden
          ? "border-wiki-gm-line bg-wiki-gm-tint text-wiki-gm"
          : "bg-wiki-accent-tint text-wiki-accent hover:border-wiki-accent border-transparent"
      }`}
    >
      <span className="truncate">{event.title}</span>
      {event.playthroughName && (
        <span className="text-wiki-muted truncate font-normal">{event.playthroughName}</span>
      )}
      {event.hidden && (
        <EyeSlashIcon size={13} role="img" aria-label={text.hiddenEvent} className="shrink-0" />
      )}
    </Link>
  );
}
