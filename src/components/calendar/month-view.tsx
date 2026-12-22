import { type Calendar, monthGrid, toDate, weekdayOf } from "@/engines/calendar";
import { es } from "@/i18n/es";
import { type CalendarEvent, eventsBetween, type Today } from "@/lib/calendar/day-events";
import { MoonIcon } from "./moon-icon";

// Un mes: grilla si la semana tiene de 2 a 7 días (entra en un celular); si no, lista de días. Sin estado.

const text = es.calendar.screen;
/** Las etiquetas que entran en un día; el resto se cuenta. */
const MAX_TAGS = 3;
const NO_EVENTS: CalendarEvent[] = [];
const NO_TODAYS: Today[] = [];

export function MonthView({
  calendar,
  year,
  month,
  selectedDay,
  onSelect,
  events = NO_EVENTS,
  todays = NO_TODAYS,
  tall = false,
}: {
  calendar: Calendar;
  year: number;
  month: number;
  selectedDay: number | null;
  onSelect: (day: number) => void;
  /** Los que tienen día exacto. */
  events?: CalendarEvent[];
  todays?: Today[];
  /** Celdas altas (la pantalla «Calendario»); sin esto, chicas (la vista previa de Ajustes). */
  tall?: boolean;
}) {
  const { weekdays, weekStyle } = calendar.config;
  const { leading, days } = monthGrid(calendar, year, month);
  const grid = weekdays.length >= 2 && weekdays.length <= 7;

  const dayButton = (day: number, dayOfMonth: number) => {
    const own = eventsBetween(events, day, day);
    const now = todays.filter((today) => today.day === day);
    const more = own.length - MAX_TAGS;
    return (
      <button
        type="button"
        data-day={day}
        data-today={now.length > 0 || undefined}
        aria-pressed={day === selectedDay}
        onClick={() => onSelect(day)}
        className={`hover:border-wiki-glass-line-strong flex h-full w-full min-w-0 border text-left text-xs ${
          now.length > 0
            ? "border-wiki-accent"
            : day === selectedDay
              ? "border-wiki-text"
              : "border-wiki-glass-line"
        } ${day === selectedDay ? "bg-wiki-selected" : "bg-wiki-glass"} ${
          grid
            ? `flex-col gap-1 rounded-[10px] p-1 pane-sm:px-2 pane-sm:py-1.5 ${tall ? "min-h-16 pane-sm:min-h-[5.25rem]" : "min-h-14"}`
            : "rounded-wiki min-h-11 flex-wrap items-center gap-x-3 gap-y-1 px-3 py-1"
        }`}
      >
        <span
          className={`flex items-start justify-between gap-1 ${grid ? "w-full flex-wrap" : ""}`}
        >
          <span
            className={`text-sm leading-tight font-bold ${now.length > 0 ? "text-wiki-accent" : ""}`}
          >
            {dayOfMonth}
          </span>
          {grid && <Moons calendar={calendar} day={day} size={11} />}
        </span>
        {!grid && weekdays.length > 0 && (
          <span className="text-wiki-muted min-w-0 truncate">
            {weekdays[weekdayOf(calendar, day) ?? 0]}
          </span>
        )}
        {now.map((today) => (
          <Tag key={today.id} grid={grid} tone="today">
            {es.timeline.scope.today(today.name)}
          </Tag>
        ))}
        {own.slice(0, MAX_TAGS).map((event) => (
          <Tag key={event.id} grid={grid} tone={event.hidden ? "gm" : "event"}>
            {event.title}
            {event.hidden && <span className="sr-only"> · {text.hiddenEvent}</span>}
          </Tag>
        ))}
        {more > 0 && (
          <span
            className={`text-wiki-muted text-[11px] ${grid ? "sr-only pane-sm:not-sr-only" : ""}`}
          >
            {text.more(more)}
          </span>
        )}
        {!grid && (
          <span className="ml-auto">
            <Moons calendar={calendar} day={day} size={16} />
          </span>
        )}
      </button>
    );
  };

  if (!grid) {
    return (
      <ol data-view="list" className="flex flex-col gap-1">
        {days.map(({ day, dayOfMonth }) => (
          <li key={day}>{dayButton(day, dayOfMonth)}</li>
        ))}
      </ol>
    );
  }

  // los días de los meses de al lado, para completar las semanas; si cada mes arranca en el primer día de la semana, no
  // siguen de largo y las casillas quedan vacías
  const first = days[0]?.day ?? 0;
  const last = days.at(-1)?.day ?? 0;
  const rest = (leading + days.length) % weekdays.length;
  const after = weekStyle === "continuous" && rest > 0 ? weekdays.length - rest : 0;
  const outside = (day: number) => (
    <div
      key={`fuera-${day}`}
      aria-hidden
      data-outside
      className={`border-wiki-glass-line rounded-[10px] border p-1 text-sm leading-tight font-bold opacity-35 pane-sm:px-2 pane-sm:py-1.5 ${tall ? "bg-wiki-glass" : ""}`}
    >
      {toDate(calendar, day).day}
    </div>
  );

  return (
    <div
      data-view="grid"
      className="grid auto-rows-auto gap-0.5 pane-sm:gap-1"
      style={{ gridTemplateColumns: `repeat(${weekdays.length}, minmax(0, 1fr))` }}
    >
      {weekdays.map((name, index) => (
        <div key={index} className="t-label truncate py-1 text-center">
          {/* En el celular no entra el nombre entero */}
          <span aria-hidden className="pane-sm:hidden">
            {name.slice(0, 3)}
          </span>
          <span className="sr-only pane-sm:not-sr-only">{name}</span>
        </div>
      ))}
      {Array.from({ length: leading }, (_, index) => outside(first - leading + index))}
      {days.map(({ day, dayOfMonth }) => (
        <div key={day} className="min-w-0">
          {dayButton(day, dayOfMonth)}
        </div>
      ))}
      {Array.from({ length: after }, (_, index) => outside(last + 1 + index))}
    </div>
  );
}

function Moons({ calendar, day, size }: { calendar: Calendar; day: number; size: number }) {
  return (
    <span className="flex flex-wrap justify-end gap-0.5 opacity-75">
      {calendar.moons.map((moon) => (
        <MoonIcon key={moon.id} moon={moon} day={day} size={size} />
      ))}
    </span>
  );
}

const tones = {
  today: "border-wiki-accent text-wiki-accent bg-transparent",
  event: "border-transparent bg-wiki-accent-tint text-wiki-accent",
  gm: "border-wiki-gm-line bg-wiki-gm-tint text-wiki-gm",
};

/** Un evento o el «hoy» dentro del día. En la grilla de un celular no entra el texto: queda una raya de su color. */
function Tag({
  tone,
  grid,
  children,
}: {
  tone: keyof typeof tones;
  grid: boolean;
  children: React.ReactNode;
}) {
  return (
    <span
      className={`max-w-full min-w-0 rounded-[5px] border text-[11.5px] font-bold ${tones[tone]} ${
        grid
          ? "h-1.5 w-full shrink-0 overflow-hidden pane-sm:h-auto pane-sm:px-1.5 pane-sm:leading-snug"
          : "truncate px-1.5"
      }`}
    >
      {grid ? (
        <span className="sr-only pane-sm:not-sr-only pane-sm:line-clamp-2 pane-sm:break-words">
          {children}
        </span>
      ) : (
        children
      )}
    </span>
  );
}
