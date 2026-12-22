import { type ReactNode, useMemo } from "react";
import type { Calendar } from "@/engines/calendar";
import { dayToX, eraBands, layoutLane, type Scale, ticks } from "@/engines/timeline";
import { es } from "@/i18n/es";
import type { ScopeMark } from "@/lib/timeline/partidas";
import { eventDateText, laneFills, laneRows } from "@/lib/timeline/view";
import type { Lane, TimelineEvent } from "@/lib/timeline/types";
import { LaneName } from "./lane-name";

const text = es.timeline.screen;
/** El alto de una fila de eventos, en píxeles. */
const ROW = 34;
/** El ancho que el apilado reserva a un evento corto para su título. */
const TITLE = 160;
/** El ancho que se le deja al nombre de una marca. */
const MARK_LABEL = 140;
/** Las marcas escriben su nombre en hasta tres filas, para que no se tapen. */
const MARK_ROWS = 3;
const MARK_ROW = 16;
/** Sin carril, el color es el del tema. */
const NO_LANE = "var(--wiki-accent)";

// La vista «Línea»: el eje, las eras de fondo y un carril por fila. No guarda estado: el zoom y el arrastre son de
// quien la usa.
export function TimelineCanvas({
  calendar,
  lanes,
  events,
  scale,
  width,
  marks = [],
  onSelect,
  onZoomCluster,
  calendarOf,
  laneHeader,
  hideEras = false,
}: {
  calendar: Calendar;
  lanes: Lane[];
  events: TimelineEvent[];
  scale: Scale;
  width: number;
  /** Inicios de campaña y «hoy»: líneas verticales sobre el eje. */
  marks?: ScopeMark[];
  onSelect: (id: string) => void;
  onZoomCluster: (ids: string[], from: number, to: number) => void;
  calendarOf?: ((event: TimelineEvent) => Calendar) | undefined;
  laneHeader?: ((lane: Lane) => ReactNode) | undefined;
  hideEras?: boolean | undefined;
}) {
  // los tramos se calculan una vez, no en cada paso del arrastre
  const byId = useMemo(() => new Map(events.map((event) => [event.id, event])), [events]);
  const shownMarks = useMemo(
    () =>
      marks
        .filter((mark) => {
          const x = dayToX(scale, mark.day);
          return x >= 0 && x <= width;
        })
        .sort((a, b) => a.day - b.day),
    [marks, scale, width],
  );
  const rows = useMemo(
    () => laneRows(calendar, lanes, events, calendarOf),
    [calendar, lanes, events, calendarOf],
  );

  const bands = hideEras ? [] : eraBands(calendar, scale, width);

  return (
    // estilo vvd (mockup v3): fondo de puntos, eje fino con puntas, eventos como pastillas y eras como barras de color
    <div
      className="rounded-wiki relative overflow-clip pt-2 pb-3"
      style={{
        minHeight: 160,
        background:
          "radial-gradient(circle, color-mix(in srgb, var(--wiki-text) 13%, transparent) 1px, transparent 1.5px) 0 0 / 22px 22px",
      }}
    >
      {shownMarks.length > 0 && (
        // lugar propio para los nombres de las marcas, arriba de los eventos
        <div
          aria-hidden
          style={{ height: Math.min(MARK_ROWS, shownMarks.length) * MARK_ROW + 4 }}
        />
      )}

      {rows.map(({ lane, spans }) => {
        const placed = layoutLane(spans, scale, width);
        const height = placed.reduce((max, one) => Math.max(max, one.row + 1), 1) * ROW;
        const fill = lane ? laneFills[lane.color] : NO_LANE;
        return (
          <div
            key={lane?.id ?? "general"}
            data-lane={lane?.id ?? "general"}
            className="relative py-1"
          >
            {lane && laneHeader ? (
              <div className="text-wiki-muted relative flex max-w-full gap-1 px-1 text-[11px] font-bold tracking-wide uppercase">
                <span
                  aria-hidden
                  className="size-2.5 shrink-0 self-center rounded-full"
                  style={{ backgroundColor: fill }}
                />
                {laneHeader(lane)}
              </div>
            ) : (
              lanes.length > 0 && (
                <p className="text-wiki-muted relative flex max-w-full px-1 pb-0.5 text-[11px] font-bold tracking-wide uppercase">
                  <LaneName lane={lane} />
                </p>
              )
            )}
            <div className="relative" style={{ height }}>
              {placed.map((one) => {
                const top = one.row * ROW;
                if (one.kind === "cluster") {
                  return (
                    <button
                      key={one.ids[0]}
                      type="button"
                      onClick={() => onZoomCluster(one.ids, one.from, one.to)}
                      className="border-wiki-glass-line-strong bg-wiki-selected hover:border-wiki-accent absolute truncate rounded-full border px-3 text-xs font-bold"
                      style={{ left: one.x, top, width: one.width, height: ROW - 6 }}
                    >
                      {text.cluster(one.ids.length)}
                    </button>
                  );
                }
                const event = byId.get(one.id)!;
                const long = one.width > TITLE;
                return (
                  <button
                    key={one.id}
                    type="button"
                    title={`${event.title} · ${eventDateText(calendarOf?.(event) ?? calendar, event)}${event.playthroughName ? ` · ${es.timeline.scope.tag(event.playthroughName)}` : ""}`}
                    onClick={() => onSelect(one.id)}
                    className="border-wiki-glass-line-strong bg-wiki-glass-strong text-wiki-text hover:border-wiki-accent absolute flex items-center gap-1.5 overflow-hidden rounded-full border px-2.5 text-left text-xs font-bold whitespace-nowrap"
                    style={{ left: one.x, top, width: long ? one.width : TITLE, height: ROW - 6 }}
                  >
                    <span
                      aria-hidden
                      className="block size-2 shrink-0 rounded-full"
                      style={{ backgroundColor: fill }}
                    />
                    <span
                      className="block min-w-0 truncate"
                      // en un tramo que viene de antes, el título se queda a la vista
                      style={long && one.x < 0 ? { paddingLeft: -one.x } : undefined}
                    >
                      {event.title}
                      {event.playthroughName && (
                        <span className="text-wiki-muted font-normal">
                          {" "}
                          · {event.playthroughName}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}

      {/* el eje: línea fina con puntas y los números debajo */}
      <div aria-hidden className="relative mt-2 h-7">
        <span className="bg-wiki-muted absolute inset-x-0 top-0 h-px opacity-60" />
        <span className="bg-wiki-muted absolute -top-[3px] left-0 size-[7px] rounded-full" />
        <span className="bg-wiki-muted absolute -top-[3px] right-0 size-[7px] rounded-full" />
        {ticks(calendar, scale, width).map((mark) => (
          <span key={mark.day} className="absolute top-0" style={{ left: mark.x }}>
            <span className="bg-wiki-muted absolute top-0 h-1.5 w-px opacity-50" />
            <span
              className={`absolute top-2 -translate-x-1/2 text-[11px] whitespace-nowrap ${mark.major ? "text-wiki-soft font-bold" : "text-wiki-muted"}`}
            >
              {mark.label}
            </span>
          </span>
        ))}
      </div>

      {bands.length > 0 && (
        // las eras: barras de color debajo del eje
        <div className="relative mt-1 h-[26px]">
          {bands.map((band, index) => {
            // el nombre se queda a la vista aunque la barra empiece antes
            const left = Math.max(0, band.x);
            const room = Math.min(width, band.x + band.width) - left;
            if (room <= 0) return null;
            const tone = index % 2 ? "var(--wiki-link)" : "var(--wiki-accent)";
            return (
              <span
                key={band.label + index}
                className="absolute inset-y-0 grid place-items-center overflow-hidden rounded-lg border px-2.5 text-xs font-semibold whitespace-nowrap"
                style={{
                  left: left + 1,
                  width: Math.max(0, room - 2),
                  borderColor: `color-mix(in srgb, ${tone} 70%, transparent)`,
                  background: `color-mix(in srgb, ${tone} 22%, transparent)`,
                  color: `color-mix(in srgb, ${tone} 60%, var(--wiki-text))`,
                }}
              >
                <span className="max-w-full truncate">{room > 24 ? band.label : ""}</span>
              </span>
            );
          })}
        </div>
      )}

      {shownMarks.map((mark, index) => {
        const x = dayToX(scale, mark.day);
        const start = mark.kind === "start";
        // cerca del borde derecho el nombre se escribe hacia la izquierda
        const flip = x > width - MARK_LABEL;
        return (
          <div
            key={mark.key}
            data-mark={mark.kind}
            className={`pointer-events-none absolute inset-y-0 border-l-2 ${start ? "border-dashed" : "border-solid"}`}
            style={{
              left: x,
              borderColor: start ? "var(--wiki-text-muted)" : "var(--wiki-accent)",
            }}
          >
            <span
              className="bg-wiki-canvas border-wiki-glass-line absolute truncate rounded-full border px-2 text-[11px] font-bold"
              style={{
                top: 4 + (index % MARK_ROWS) * MARK_ROW,
                maxWidth: MARK_LABEL,
                ...(flip ? { right: 2 } : { left: 2 }),
              }}
            >
              {start ? es.timeline.scope.startFlag(mark.name) : es.timeline.scope.today(mark.name)}
            </span>
          </div>
        );
      })}
    </div>
  );
}
