"use client";

import { PlusIcon } from "@/components/icons/plus";
import { XIcon } from "@/components/icons/x";
import { useRouter } from "@/components/panels/panel-context";
import { type ReactNode, useState, useTransition } from "react";
import {
  type Calendar,
  exampleCalendar,
  formatDate,
  MAX_MONTHS,
  MAX_WEEKDAYS,
  moonColors,
} from "@/engines/calendar";
import { es } from "@/i18n/es";
import {
  type Draft,
  draftErrors,
  draftFrom,
  datesShift,
  removeEra,
  toInput,
} from "@/lib/calendar/editor";
import {
  type CalendarOutcome,
  deleteCalendar,
  saveCalendar,
  setDefaultCalendar,
} from "@/server/actions/calendars";
import { MonthView } from "./month-view";

const text = es.calendar.editor;
const field = "border-wiki-border bg-wiki-canvas rounded-wiki min-w-0 border px-2 py-1 text-sm";
const button =
  "border-wiki-border hover:bg-wiki-hover rounded-wiki border px-3 py-1 text-sm disabled:opacity-50";
/** El máximo de lunas que acepta la base. */
const MAX_MOONS = 6;

type Editing = { id: string | null; draft: Draft };

// El editor de calendarios (Ajustes, solo el GM): la lista y el formulario de uno. Nada se guarda hasta «Guardar».
export function CalendarEditor({
  worldSlug,
  calendars,
}: {
  worldSlug: string;
  calendars: Calendar[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [editing, setEditing] = useState<Editing | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = (action: () => Promise<CalendarOutcome>, done?: () => void) => {
    setError(null);
    startTransition(async () => {
      const outcome = await action();
      if (!outcome.ok) {
        setError(outcome.error);
        return;
      }
      done?.();
      router.refresh();
    });
  };

  const open = (next: Editing | null) => {
    setError(null);
    setEditing(next);
  };

  const alert = error && (
    <p role="alert" className="text-wiki-danger text-sm">
      {error}
    </p>
  );

  if (editing) {
    return (
      <CalendarForm
        draft={editing.draft}
        saved={calendars.find((one) => one.id === editing.id)}
        others={calendars.filter((one) => one.id !== editing.id)}
        pending={pending}
        alert={alert}
        onChange={(draft) => setEditing({ ...editing, draft })}
        onCancel={() => open(null)}
        onSave={() =>
          run(
            () => saveCalendar({ worldSlug, id: editing.id, ...toInput(editing.draft) }),
            () => setEditing(null),
          )
        }
      />
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {calendars.length === 0 ? (
        <p className="text-wiki-muted text-sm">{text.empty}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {calendars.map((calendar) => (
            <li
              key={calendar.id}
              className="border-wiki-border bg-wiki-panel rounded-wiki wiki-surface flex flex-wrap items-center gap-2 border p-3"
            >
              <span className="min-w-0 flex-1 font-bold break-words">{calendar.name}</span>
              {calendar.isDefault ? (
                <span className="text-wiki-muted text-xs">{text.isDefault}</span>
              ) : (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => run(() => setDefaultCalendar({ worldSlug, id: calendar.id }))}
                  className={button}
                >
                  {text.makeDefault}
                </button>
              )}
              <button
                type="button"
                disabled={pending}
                onClick={() => open({ id: calendar.id, draft: draftFrom(calendar) })}
                className={button}
              >
                {text.edit}
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={() => {
                  if (!window.confirm(text.confirmDelete(calendar.name))) return;
                  run(() => deleteCalendar({ worldSlug, id: calendar.id }));
                }}
                className={`${button} text-wiki-danger`}
              >
                {text.delete}
              </button>
            </li>
          ))}
        </ul>
      )}
      {alert}
      <button
        type="button"
        onClick={() => open({ id: null, draft: draftFrom(exampleCalendar) })}
        className="bg-wiki-accent text-wiki-bg rounded-wiki self-start px-3 py-1 text-sm font-semibold"
      >
        {text.new}
      </button>
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="border-wiki-border rounded-wiki flex min-w-0 flex-col gap-2 border p-3">
      <legend className="px-1 font-bold">{title}</legend>
      {children}
    </fieldset>
  );
}

function RemoveButton({ what, onClick }: { what: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={text.remove(what)}
      onClick={onClick}
      className="text-wiki-muted hover:text-wiki-danger rounded-wiki shrink-0 p-1"
    >
      <XIcon size={16} />
    </button>
  );
}

function AddButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`${button} flex items-center gap-1 self-start`}
    >
      <PlusIcon size={14} /> {children}
    </button>
  );
}

function replace<T>(list: T[], index: number, patch: Partial<T>): T[] {
  return list.map((item, at) => (at === index ? { ...item, ...patch } : item));
}

function without<T>(list: T[], index: number): T[] {
  return list.filter((_, at) => at !== index);
}

function CalendarForm({
  draft,
  saved,
  others,
  pending,
  alert,
  onChange,
  onCancel,
  onSave,
}: {
  draft: Draft;
  saved: Calendar | undefined;
  others: Calendar[];
  pending: boolean;
  alert: ReactNode;
  onChange: (draft: Draft) => void;
  onCancel: () => void;
  onSave: () => void;
}) {
  const errors = draftErrors(draft);
  const set = (patch: Partial<Draft>) => onChange({ ...draft, ...patch });
  const { epochDay } = toInput(draft);

  return (
    // se guarda solo con el botón: Enter en un campo no hace nada
    <form onSubmit={(event) => event.preventDefault()} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm">
        {text.name}
        <input
          value={draft.name}
          maxLength={60}
          onChange={(event) => set({ name: event.target.value })}
          className={field}
        />
      </label>

      <Group title={text.months}>
        {draft.months.map((month, index) => (
          <div key={index} className="flex items-center gap-2">
            <input
              aria-label={text.monthName(index + 1)}
              value={month.name}
              onChange={(event) =>
                set({ months: replace(draft.months, index, { name: event.target.value }) })
              }
              className={`${field} flex-1`}
            />
            <input
              type="number"
              aria-label={text.monthDays(index + 1)}
              value={month.days}
              onChange={(event) =>
                set({ months: replace(draft.months, index, { days: event.target.value }) })
              }
              className={`${field} w-20`}
            />
            <span className="text-wiki-muted text-xs">{text.days}</span>
            <RemoveButton
              what={text.monthLabel(index + 1)}
              onClick={() => set({ months: without(draft.months, index) })}
            />
          </div>
        ))}
        {draft.months.length < MAX_MONTHS && (
          <AddButton onClick={() => set({ months: [...draft.months, { name: "", days: "30" }] })}>
            {text.addMonth}
          </AddButton>
        )}
      </Group>

      <Group title={text.week}>
        <p className="text-wiki-muted text-xs">{text.weekHint}</p>
        {draft.weekdays.map((name, index) => (
          <div key={index} className="flex items-center gap-2">
            <input
              aria-label={text.weekdayName(index + 1)}
              value={name}
              onChange={(event) =>
                set({
                  weekdays: draft.weekdays.map((one, at) =>
                    at === index ? event.target.value : one,
                  ),
                })
              }
              className={`${field} flex-1`}
            />
            <RemoveButton
              what={text.weekdayLabel(index + 1)}
              onClick={() => set({ weekdays: without(draft.weekdays, index) })}
            />
          </div>
        ))}
        {draft.weekdays.length < MAX_WEEKDAYS && (
          <AddButton onClick={() => set({ weekdays: [...draft.weekdays, ""] })}>
            {text.addWeekday}
          </AddButton>
        )}
        {draft.weekdays.length > 0 && (
          <label className="flex flex-col gap-1 text-sm">
            {text.weekStyle}
            <select
              value={draft.weekStyle}
              onChange={(event) =>
                set({ weekStyle: event.target.value === "monthly" ? "monthly" : "continuous" })
              }
              className={field}
            >
              <option value="continuous">{text.weekStyles.continuous}</option>
              <option value="monthly">{text.weekStyles.monthly}</option>
            </select>
          </label>
        )}
      </Group>

      <Group title={text.eras}>
        {draft.eras.map((era, index) => (
          <div key={index} className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <input
                aria-label={text.eraName(index + 1)}
                placeholder={text.eraNamePlaceholder}
                value={era.name}
                onChange={(event) =>
                  set({ eras: replace(draft.eras, index, { name: event.target.value }) })
                }
                className={`${field} flex-1`}
              />
              <input
                aria-label={text.eraAbbr(index + 1)}
                placeholder={text.eraAbbrPlaceholder}
                value={era.abbr}
                onChange={(event) =>
                  set({ eras: replace(draft.eras, index, { abbr: event.target.value }) })
                }
                className={`${field} w-20`}
              />
              <RemoveButton
                what={text.eraLabel(index + 1)}
                onClick={() => {
                  const eras = removeEra(draft.eras, index);
                  set({ eras, beforeEra: eras.length > 0 ? draft.beforeEra : null });
                }}
              />
            </div>
            {index === 0 ? (
              <p className="text-wiki-muted text-xs">{text.firstEraHint}</p>
            ) : (
              <label className="flex flex-wrap items-center gap-2 text-xs">
                {text.eraStartsAt}
                <input
                  type="number"
                  value={era.startsAt}
                  onChange={(event) =>
                    set({ eras: replace(draft.eras, index, { startsAt: event.target.value }) })
                  }
                  className={`${field} w-24`}
                />
                {text.eraStartsAfter}
              </label>
            )}
          </div>
        ))}
        <AddButton
          onClick={() => set({ eras: [...draft.eras, { name: "", abbr: "", startsAt: "101" }] })}
        >
          {text.addEra}
        </AddButton>
        {draft.eras.length > 0 && (
          <>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={draft.beforeEra !== null}
                onChange={(event) =>
                  set({ beforeEra: event.target.checked ? { name: "", abbr: "" } : null })
                }
              />
              {text.hasBeforeEra}
            </label>
            {draft.beforeEra && (
              <div className="flex items-center gap-2">
                <input
                  aria-label={text.beforeEraName}
                  placeholder={text.eraNamePlaceholder}
                  value={draft.beforeEra.name}
                  onChange={(event) =>
                    set({
                      beforeEra: { abbr: draft.beforeEra?.abbr ?? "", name: event.target.value },
                    })
                  }
                  className={`${field} flex-1`}
                />
                <input
                  aria-label={text.beforeEraAbbr}
                  placeholder={text.eraAbbrPlaceholder}
                  value={draft.beforeEra.abbr}
                  onChange={(event) =>
                    set({
                      beforeEra: { name: draft.beforeEra?.name ?? "", abbr: event.target.value },
                    })
                  }
                  className={`${field} w-20`}
                />
              </div>
            )}
          </>
        )}
      </Group>

      <label className="flex flex-col gap-1 text-sm">
        {text.epochDay}
        <input
          type="number"
          value={draft.epochDay}
          onChange={(event) => set({ epochDay: event.target.value })}
          className={`${field} w-40`}
        />
        <span className="text-wiki-muted text-xs">{text.epochHint}</span>
        {Number.isSafeInteger(epochDay) &&
          others.map((other) => (
            <span key={other.id} className="text-wiki-muted text-xs">
              {text.epochMatches(formatDate(other, epochDay, "day"), other.name)}
            </span>
          ))}
      </label>

      <Group title={text.moons}>
        {draft.moons.map((moon, index) => (
          <div
            key={index}
            className="border-wiki-border flex flex-wrap items-end gap-2 border-b pb-2 text-xs"
          >
            <input
              aria-label={text.moonName(index + 1)}
              value={moon.name}
              maxLength={60}
              onChange={(event) =>
                set({ moons: replace(draft.moons, index, { name: event.target.value }) })
              }
              className={`${field} w-full pane-sm:w-40`}
            />
            <label className="flex flex-col gap-1">
              {text.cycleDays}
              <input
                type="number"
                value={moon.cycleDays}
                onChange={(event) =>
                  set({ moons: replace(draft.moons, index, { cycleDays: event.target.value }) })
                }
                className={`${field} w-24`}
              />
            </label>
            <label className="flex flex-col gap-1">
              {text.offsetDays}
              <input
                type="number"
                value={moon.offsetDays}
                onChange={(event) =>
                  set({ moons: replace(draft.moons, index, { offsetDays: event.target.value }) })
                }
                className={`${field} w-28`}
              />
            </label>
            <label className="flex flex-col gap-1">
              {text.color}
              <select
                value={moon.color}
                onChange={(event) => {
                  const color = moonColors.find((one) => one === event.target.value);
                  if (color) set({ moons: replace(draft.moons, index, { color }) });
                }}
                className={field}
              >
                {moonColors.map((color) => (
                  <option key={color} value={color}>
                    {color}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-1 py-1">
              <input
                type="checkbox"
                checked={moon.secret}
                onChange={(event) =>
                  set({ moons: replace(draft.moons, index, { secret: event.target.checked }) })
                }
              />
              {text.secret}
            </label>
            <RemoveButton
              what={text.moonLabel(index + 1)}
              onClick={() => set({ moons: without(draft.moons, index) })}
            />
          </div>
        ))}
        {draft.moons.length < MAX_MOONS && (
          <AddButton
            onClick={() =>
              set({
                moons: [
                  ...draft.moons,
                  { name: "", cycleDays: "30", offsetDays: "0", color: "plata", secret: false },
                ],
              })
            }
          >
            {text.addMoon}
          </AddButton>
        )}
      </Group>

      {errors.length === 0 ? (
        <Preview draft={draft} />
      ) : (
        <ul role="alert" className="text-wiki-danger list-disc pl-5 text-sm">
          {errors.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      )}
      {saved && datesShift(saved, draft) && (
        <p role="status" className="text-wiki-danger text-sm font-semibold">
          {text.monthsWarning}
        </p>
      )}
      {alert}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onSave}
          disabled={pending || errors.length > 0}
          className="bg-wiki-accent text-wiki-bg rounded-wiki px-3 py-1 text-sm font-semibold disabled:opacity-50"
        >
          {pending ? text.saving : text.save}
        </button>
        <button type="button" onClick={onCancel} disabled={pending} className={button}>
          {text.cancel}
        </button>
      </div>
    </form>
  );
}

/** Un mes del borrador, para mirar antes de guardar. Solo se dibuja si no hay errores. */
function Preview({ draft }: { draft: Draft }) {
  const [month, setMonth] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const input = toInput(draft);
  const calendar: Calendar = {
    ...input,
    id: "preview",
    isDefault: false,
    moons: input.moons.map((moon, index) => ({ ...moon, id: String(index) })),
  };
  const shown = Math.min(month, input.config.months.length - 1);

  return (
    <section className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-bold">{text.preview}</h3>
        <select
          aria-label={es.calendar.screen.month}
          value={shown}
          onChange={(event) => setMonth(Number(event.target.value))}
          className={field}
        >
          {input.config.months.map((one, index) => (
            <option key={index} value={index}>
              {one.name}
            </option>
          ))}
        </select>
      </div>
      <MonthView
        calendar={calendar}
        year={1}
        month={shown}
        selectedDay={selected}
        onSelect={setSelected}
      />
    </section>
  );
}
