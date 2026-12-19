import { useMemo } from "react";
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
const TITLE = 120;
/** El ancho que se le deja al nombre de una marca. */
const MARK_LABEL = 140;
/** Las marcas escriben su nombre en hasta tres filas, para que no se tapen. */
const MARK_ROWS = 3;
const MARK_ROW = 16;
/** Lo que ocupan arriba el nombre de las eras (20) y los números del eje (24). */
const AXIS = 44;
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
  const rows = useMemo(() => laneRows(calendar, lanes, events), [calendar, lanes, events]);

  return (
    // el margen de arriba (para el nombre de las eras) es relleno: un margen del eje movería todo el lienzo
    <div className="relative overflow-clip pt-5" style={{ minHeight: 160 }}>
      {eraBands(calendar, scale, width).map((band, index) => {
        // el nombre se queda a la vista aunque la franja empiece antes
        const left = Math.max(0, band.x);
        const room = Math.min(width, band.x + band.width) - left;
        return (
          <div key={band.label + index}>
            <div
              aria-hidden
              className={`border-wiki-border absolute inset-y-0 border-l ${index % 2 ? "" : "bg-wiki-panel"}`}
              style={{ left: band.x, width: band.width }}
            />
            {room > 20 && (
              <span
                className="text-wiki-muted absolute top-0 truncate px-1 text-xs tracking-wide uppercase"
                style={{ left, width: room }}
              >
                {band.label}
              </span>
            )}
          </div>
        );
      })}

      <div aria-hidden className="border-wiki-border relative h-6 border-b">
        {ticks(calendar, scale, width).map((mark) => (
          <span
            key={mark.day}
            className={`border-wiki-border absolute bottom-0 border-l pl-1 text-xs whitespace-nowrap ${mark.major ? "font-bold" : "text-wiki-muted"}`}
            style={{ left: mark.x }}
          >
            {mark.label}
          </span>
        ))}
      </div>

      {shownMarks.length > 0 && (
        // lugar propio para los nombres de las marcas, debajo del eje
        <div aria-hidden style={{ height: Math.min(MARK_ROWS, shownMarks.length) * MARK_ROW }} />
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
              className="bg-wiki-canvas absolute truncate px-1 text-xs font-bold"
              style={{
                top: AXIS + (index % MARK_ROWS) * MARK_ROW,
                maxWidth: MARK_LABEL,
                ...(flip ? { right: 0 } : { left: 0 }),
              }}
            >
              {start ? es.timeline.scope.startFlag(mark.name) : es.timeline.scope.today(mark.name)}
            </span>
          </div>
        );
      })}

      {rows.map(({ lane, spans }) => {
        const placed = layoutLane(spans, scale, width);
        const height = placed.reduce((max, one) => Math.max(max, one.row + 1), 1) * ROW;
        const fill = lane ? laneFills[lane.color] : NO_LANE;
        return (
          <div
            key={lane?.id ?? "general"}
            data-lane={lane?.id ?? "general"}
            className="border-wiki-border relative border-b py-1"
          >
            {lanes.length > 0 && (
              <p className="relative flex max-w-full px-1 text-xs font-bold">
                <LaneName lane={lane} />
              </p>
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
                      className="border-wiki-border bg-wiki-canvas hover:bg-wiki-hover rounded-wiki absolute truncate border border-dashed px-2 text-xs"
                      style={{ left: one.x, top, width: one.width, height: ROW - 4 }}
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
                    title={`${event.title} · ${eventDateText(calendar, event)}${event.playthroughName ? ` · ${es.timeline.scope.tag(event.playthroughName)}` : ""}`}
                    onClick={() => onSelect(one.id)}
                    className="hover:bg-wiki-hover rounded-wiki absolute flex flex-col justify-center gap-0.5 text-left text-xs"
                    style={{ left: one.x, top, width: long ? one.width : TITLE, height: ROW - 4 }}
                  >
                    <span
                      aria-hidden
                      className="block h-1.5 shrink-0 rounded-full"
                      style={{
                        width: event.endDay === null ? 12 : one.width,
                        backgroundColor: fill,
                      }}
                    />
                    <span
                      className="block w-full truncate"
                      // en un tramo que viene de antes, el título se queda a la vista
                      style={long && one.x < 0 ? { paddingLeft: -one.x } : undefined}
                    >
                      {event.title}
                      {event.playthroughName && (
                        <span className="text-wiki-muted"> · {event.playthroughName}</span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
