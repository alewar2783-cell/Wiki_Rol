import { useMemo } from "react";
import { EyeSlashIcon } from "@/components/icons/eye-slash";
import { StackIcon } from "@/components/icons/stack";
import { PageIconInWorld } from "@/components/pages/page-icon-in-world";
import type { Calendar } from "@/engines/calendar";
import { dayToX, eraBands, eventSpan, type Scale, ticks } from "@/engines/timeline";
import { es } from "@/i18n/es";
import {
  groupName,
  minorTicks,
  placeEras,
  placeEvents,
  placeMarks,
  readableTicks,
} from "@/lib/timeline/draw";
import type { ScopeMark } from "@/lib/timeline/partidas";
import { eraNames, eventDateText, laneFills } from "@/lib/timeline/view";
import type { Lane, TimelineEvent } from "@/lib/timeline/types";
import { MARK_ROW, MarkChip, markColor, markLabel } from "./timeline-marks";

const text = es.timeline.screen;
/** El alto de una fila de pastillas y el de una fila de eras, en píxeles. */
const ROW = 34;
/** En un celular hay más aire entre filas: cada pastilla se toca en 44 px. */
const TOUCH = { width: 480, row: 46 };
/** De la pastilla más baja al eje. */
const STEM = 40;
/** Las filas de pastillas antes de agrupar, cuando el alto no lo dice la pantalla. */
const ROWS = 4;
/** Aunque haya alto de sobra, más filas que estas se leen peor que un grupo. */
const MAX_ROWS = 5;
/** Lo que tapan las barras que flotan encima cuando ocupa todo el panel. */
const FLOATING = { top: 60, bottom: 84 };

/** El fondo de puntos del lienzo. */
export const dotted =
  "radial-gradient(circle, color-mix(in srgb, var(--wiki-text) 13%, transparent) 1px, transparent 1.5px) 0 0 / 22px 22px";

export const eraTone = (index: number) => (index % 2 ? "var(--wiki-link)" : "var(--wiki-accent)");

// La vista «Línea»: el eje, los eventos como pastillas unidas a él por un hilo, y debajo las eras y las marcas. No
// guarda estado: el zoom y el arrastre son de quien la usa.
export function TimelineCanvas({
  calendar,
  lanes,
  events,
  scale,
  width,
  height = 0,
  marks = [],
  selected = null,
  onSelect,
  onZoomCluster,
  hideEras = false,
}: {
  calendar: Calendar;
  lanes: Lane[];
  events: TimelineEvent[];
  scale: Scale;
  width: number;
  /** El alto del panel que ocupa entero, con barras flotando encima; 0: mide lo que necesite. */
  height?: number;
  /** Inicios de campaña y «hoy». */
  marks?: ScopeMark[];
  selected?: string | null;
  onSelect: (id: string) => void;
  onZoomCluster: (ids: string[], from: number, to: number) => void;
  hideEras?: boolean | undefined;
}) {
  // los tramos se calculan una vez, no en cada paso del arrastre
  const byId = useMemo(
    () =>
      new Map(
        events.map((event) => [
          event.id,
          { event, span: { id: event.id, ...eventSpan(calendar, event) } },
        ]),
      ),
    [calendar, events],
  );
  const fills = new Map(lanes.map((lane) => [lane.id, laneFills[lane.color]]));
  const fillOf = (event: TimelineEvent) => fills.get(event.laneId ?? "") ?? "var(--wiki-text)";

  const touch = width < TOUCH.width;
  const row = touch ? TOUCH.row : ROW;
  const space = height ? FLOATING : { top: 14, bottom: 14 };
  const maxRows = height
    ? Math.min(MAX_ROWS, Math.max(3, Math.floor((height * 0.55 - space.top - STEM) / row)))
    : ROWS;
  const placed = placeEvents([...byId.values()], scale, width, maxRows);
  const rows = placed.reduce((max, one) => Math.max(max, one.row + 1), 1);
  const axis = Math.max(space.top + STEM + (rows - 1) * row, Math.round(height * 0.4));

  const eras = hideEras
    ? []
    : placeEras(eraBands(calendar, scale, width), eraNames(calendar), width);
  const eraTop = axis + 38;
  const eraRows = eras.reduce((max, one) => Math.max(max, one.row + 1), 0);
  const flags = placeMarks(marks, markLabel, scale, width);
  const markTop = eraTop + eraRows * ROW + 4;
  const markRows = flags.reduce((max, one) => Math.max(max, one.row + 1), 0);

  const axisTicks = ticks(calendar, scale, width);

  return (
    <div
      className="relative overflow-hidden"
      style={{ height: Math.max(height, markTop + markRows * MARK_ROW + space.bottom) }}
    >
      {/* los hilos de las marcas y de los eventos, detrás de todo */}
      {flags.map(({ mark, x, row: line }) => (
        <span
          key={mark.key}
          aria-hidden
          className="absolute w-px"
          style={{
            left: x,
            top: axis,
            height: markTop - axis + line * MARK_ROW + 2,
            background: markColor(mark),
          }}
        />
      ))}
      {placed.map((one) => (
        <span
          key={one.ids[0]}
          aria-hidden
          className="bg-wiki-glass-line-strong absolute w-px"
          style={{
            left: one.x,
            top: axis - STEM - one.row * row + 14,
            height: STEM - 14 + one.row * row,
          }}
        />
      ))}

      {/* el eje: línea fina con puntas, rayitas y los números debajo */}
      <div aria-hidden className="absolute inset-x-0" style={{ top: axis }}>
        <span className="bg-wiki-muted absolute inset-x-3 top-0 h-px opacity-60" />
        <span className="bg-wiki-muted absolute -top-[3px] left-2.5 size-[7px] rounded-full" />
        <span className="bg-wiki-muted absolute -top-[3px] right-2.5 size-[7px] rounded-full" />
        {minorTicks(axisTicks, width).map((x) => (
          <span
            key={x}
            className="bg-wiki-muted absolute -top-[3px] h-1.5 w-px opacity-35"
            style={{ left: x }}
          />
        ))}
        {readableTicks(axisTicks, width).map((mark) => (
          <span
            key={mark.day}
            className={`bg-wiki-bg absolute top-2.5 -translate-x-1/2 rounded px-1 text-[11px] whitespace-nowrap ${mark.major ? "text-wiki-soft font-bold" : "text-wiki-muted"}`}
            style={{ left: mark.x }}
          >
            {mark.label}
          </span>
        ))}
      </div>

      {/* lo que dura cada evento, sobre el eje */}
      {[...byId.values()].map(({ event, span }) => {
        const left = Math.max(0, dayToX(scale, span.from));
        const right = Math.min(width, dayToX(scale, span.to + 1));
        if (right - left < 8) return null;
        return (
          <span
            key={event.id}
            aria-hidden
            className="absolute h-[5px] rounded-full opacity-45"
            style={{ left, top: axis - 2, width: right - left, backgroundColor: fillOf(event) }}
          />
        );
      })}

      {placed.map((one) => {
        const first = byId.get(one.ids[0]!)!.event;
        const chosen = one.ids.includes(selected ?? "");
        const group = one.ids.length > 1;
        const hidden = !group && first.visibility === "gm";
        const members = one.ids.map((id) => byId.get(id)!.event);
        const name = group ? groupName(members) : null;
        const place = {
          left: one.center,
          top: axis - STEM - one.row * row,
          maxWidth: one.size,
        };
        const pill = `absolute inline-flex h-7 -translate-x-1/2 items-center gap-1.5 rounded-full border px-3 text-xs font-bold whitespace-nowrap before:absolute before:inset-x-0 before:content-[''] hover:z-10 ${touch ? "before:-inset-y-2" : "before:-inset-y-[3px]"}`;
        return (
          <div key={one.ids[0]} data-event={one.ids.length}>
            <span
              aria-hidden
              className="absolute size-2.5 -translate-1/2 rounded-full"
              style={{
                left: one.x,
                top: axis,
                backgroundColor: chosen ? "var(--wiki-accent)" : fillOf(first),
                boxShadow: "0 0 0 3px var(--wiki-bg)",
              }}
            />
            {group ? (
              <button
                type="button"
                onClick={() => onZoomCluster(one.ids, ...zoomRange(members, calendar))}
                className={`${pill} border-wiki-glass-line-strong hover:border-wiki-accent text-wiki-text`}
                style={{
                  ...place,
                  background:
                    "linear-gradient(var(--wiki-selected), var(--wiki-selected)), var(--wiki-canvas)",
                }}
              >
                <StackIcon size={15} className="shrink-0" />
                <span className="truncate">
                  {name && `${name} · `}
                  {text.cluster(one.ids.length)}
                </span>
              </button>
            ) : (
              <button
                type="button"
                title={`${first.title} · ${eventDateText(calendar, first)}${first.playthroughName ? ` · ${es.timeline.scope.tag(first.playthroughName)}` : ""}`}
                onClick={() => onSelect(first.id)}
                className={`${pill} hover:border-wiki-accent ${chosen ? "border-wiki-accent z-10" : hidden ? "border-wiki-gm-line" : "border-wiki-glass-line-strong"} ${hidden ? "text-wiki-gm" : "text-wiki-text"} bg-wiki-glass-strong`}
                style={place}
              >
                {first.page && "id" in first.page && first.page.icon && (
                  <PageIconInWorld icon={first.page.icon} size="18px" />
                )}
                <span className="truncate">
                  {first.title}
                  {first.playthroughName && (
                    <span className="text-wiki-muted font-normal"> · {first.playthroughName}</span>
                  )}
                </span>
                {hidden && (
                  <EyeSlashIcon
                    size={14}
                    aria-label={text.gmOnly}
                    className="shrink-0"
                    role="img"
                  />
                )}
              </button>
            )}
          </div>
        );
      })}

      {eras.map((era) => {
        const tone = eraTone(era.index);
        const color = `color-mix(in srgb, ${tone} 60%, var(--wiki-text))`;
        return (
          <div
            key={era.label + era.index}
            title={era.label}
            className="absolute grid h-[26px] place-items-center rounded-lg border px-2.5 text-xs font-semibold whitespace-nowrap"
            style={{
              left: era.left + 1,
              top: eraTop + era.row * ROW,
              width: Math.max(8, era.width - 2),
              borderColor: `color-mix(in srgb, ${tone} 70%, transparent)`,
              background: `color-mix(in srgb, ${tone} 22%, transparent)`,
              color,
            }}
          >
            <span className={era.short ? "absolute left-[calc(100%+8px)]" : "max-w-full truncate"}>
              {era.label}
            </span>
          </div>
        );
      })}

      {flags.map((one) => (
        <MarkChip key={one.mark.key} placed={one} top={markTop + one.row * MARK_ROW} />
      ))}
    </div>
  );
}

/** Los días que abarca un grupo, para acercarse a él. */
function zoomRange(events: TimelineEvent[], calendar: Calendar): [number, number] {
  const spans = events.map((event) => eventSpan(calendar, event));
  return [Math.min(...spans.map((one) => one.from)), Math.max(...spans.map((one) => one.from))];
}
