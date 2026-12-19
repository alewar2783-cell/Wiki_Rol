import { type Calendar, monthGrid, weekdayOf } from "@/engines/calendar";
import { MoonIcon } from "./moon-icon";

// Un mes: grilla si la semana tiene de 2 a 7 días (entra en un celular); si no, lista de días. Sin estado.

export function MonthView({
  calendar,
  year,
  month,
  selectedDay,
  onSelect,
}: {
  calendar: Calendar;
  year: number;
  month: number;
  selectedDay: number | null;
  onSelect: (day: number) => void;
}) {
  const { weekdays } = calendar.config;
  const { leading, days } = monthGrid(calendar, year, month);
  const grid = weekdays.length >= 2 && weekdays.length <= 7;

  const dayButton = (day: number, dayOfMonth: number) => (
    <button
      type="button"
      data-day={day}
      aria-pressed={day === selectedDay}
      onClick={() => onSelect(day)}
      className={`rounded-wiki hover:bg-wiki-hover flex h-full w-full border text-left text-sm ${
        day === selectedDay ? "border-wiki-accent" : "border-wiki-border"
      } ${grid ? "min-h-14 flex-col gap-1 p-1" : "items-center gap-3 px-2 py-1"}`}
    >
      <span className="font-semibold">{dayOfMonth}</span>
      {!grid && weekdays.length > 0 && (
        <span className="text-wiki-muted min-w-0 truncate">
          {weekdays[weekdayOf(calendar, day) ?? 0]}
        </span>
      )}
      <span className={`flex flex-wrap gap-0.5 ${grid ? "" : "ml-auto justify-end"}`}>
        {calendar.moons.map((moon) => (
          <MoonIcon key={moon.id} moon={moon} day={day} size={grid ? 11 : 16} />
        ))}
      </span>
    </button>
  );

  if (!grid) {
    return (
      <ol data-view="list" className="flex flex-col gap-1">
        {days.map(({ day, dayOfMonth }) => (
          <li key={day}>{dayButton(day, dayOfMonth)}</li>
        ))}
      </ol>
    );
  }

  return (
    <div
      data-view="grid"
      className="grid gap-0.5 pane-sm:gap-1"
      style={{ gridTemplateColumns: `repeat(${weekdays.length}, minmax(0, 1fr))` }}
    >
      {weekdays.map((name, index) => (
        <div key={index} className="text-wiki-muted truncate text-center text-xs font-semibold">
          {/* En el celular no entra el nombre entero */}
          <span aria-hidden className="pane-sm:hidden">
            {name.slice(0, 3)}
          </span>
          <span className="sr-only pane-sm:not-sr-only">{name}</span>
        </div>
      ))}
      {Array.from({ length: leading }, (_, index) => (
        <div key={`vacia-${index}`} />
      ))}
      {days.map(({ day, dayOfMonth }) => (
        <div key={day}>{dayButton(day, dayOfMonth)}</div>
      ))}
    </div>
  );
}
