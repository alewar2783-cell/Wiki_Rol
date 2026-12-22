import Link from "next/link";
import { ClockCounterClockwiseIcon } from "@/components/icons/clock-counter-clockwise";
import { CompassIcon } from "@/components/icons/compass";
import type { Calendar } from "@/engines/calendar";
import { dayToX, eraBands, eventSpan, groupPoints, ticks } from "@/engines/timeline";
import { es } from "@/i18n/es";
import { placeMarks, readableTicks } from "@/lib/timeline/draw";
import { isGlobalLine } from "@/lib/timeline/overview";
import type { ScopeMark } from "@/lib/timeline/partidas";
import { eraNames, eventDateText } from "@/lib/timeline/view";
import type { TimelineEvent } from "@/lib/timeline/types";
import { eraTone } from "./timeline-canvas";
import { MARK_ROW, MarkChip, markColor, markLabel } from "./timeline-marks";
import type { TimelineView } from "./timeline-view";

/** Dos puntos más juntos que esto se dibujan como uno; en un celular, con lugar para el dedo. */
const dotGap = (width: number) => (width < 480 ? 30 : 13);

export type TrackRow = { id: string; name: string; calendar: Calendar; events: TimelineEvent[] };

// Todas las líneas en paralelo: una fila por línea, con su nombre a la izquierda y su pista a la derecha. Comparten la
// escala, que va al pie; se arrastra y se acerca como una sola.
export function ParallelTracks({
  worldSlug,
  worldName,
  view,
  axis,
  rows,
  marks,
  hideEras,
}: {
  worldSlug: string;
  worldName: string;
  view: TimelineView;
  /** El calendario de la escala. */
  axis: Calendar;
  rows: TrackRow[];
  marks: ScopeMark[];
  hideEras: boolean;
}) {
  const { width, scale, viewport, pointerHandlers, select, selected, zoomCluster } = view;
  const flags = width ? placeMarks(marks, markLabel, scale, width) : [];
  const flagRows = flags.reduce((max, one) => Math.max(max, one.row + 1), 0);

  const nameLink = (row: TrackRow, className: string) => {
    const Icon = isGlobalLine(row.name, worldName) ? CompassIcon : ClockCounterClockwiseIcon;
    return (
      <Link
        href={`/w/${worldSlug}/linea?linea=${row.id}`}
        className={`items-center gap-2 text-sm ${className}`}
      >
        <Icon size={17} className="text-wiki-muted shrink-0" />
        <span className="line-clamp-2 min-w-0 leading-tight font-bold break-words">{row.name}</span>
        <span className="text-wiki-muted ml-auto shrink-0 text-[11px]">
          {es.timeline.screen.cluster(row.events.length)}
        </span>
      </Link>
    );
  };

  return (
    <div className="flex min-w-0 gap-3">
      <div className="hidden w-48 shrink-0 flex-col gap-1.5 pane-md:flex">
        {rows.map((row) => (
          <div key={row.id} className="h-[54px]">
            {nameLink(
              row,
              "border-wiki-glass-line bg-wiki-glass hover:border-wiki-glass-line-strong flex h-full rounded-xl border px-2.5",
            )}
          </div>
        ))}
      </div>

      <div
        ref={viewport}
        {...pointerHandlers}
        className="relative min-w-0 flex-1 cursor-grab touch-pan-y select-none active:cursor-grabbing"
      >
        <div className="flex flex-col gap-1.5">
          {rows.map((row) => (
            <div key={row.id} className="min-w-0">
              {/* en un celular el nombre va arriba de su pista */}
              {nameLink(row, "flex min-h-11 px-1 pane-md:hidden")}
              <div
                data-track={row.id}
                className="border-wiki-glass-line bg-wiki-bg relative h-[54px] overflow-hidden rounded-xl border"
              >
                {width > 0 && (
                  <Track
                    row={row}
                    width={width}
                    scale={scale}
                    marks={marks}
                    hideEras={hideEras}
                    selected={selected}
                    onSelect={select}
                    onZoomCluster={zoomCluster}
                  />
                )}
              </div>
            </div>
          ))}
        </div>
        {/* la escala compartida y, debajo, los nombres de las marcas */}
        <div className="relative" style={{ height: 26 + flagRows * MARK_ROW }}>
          {width > 0 &&
            readableTicks(ticks(axis, scale, width), width).map((mark) => (
              <span
                key={mark.day}
                aria-hidden
                className={`absolute top-1 -translate-x-1/2 text-[11px] whitespace-nowrap ${mark.major ? "text-wiki-soft font-bold" : "text-wiki-muted"}`}
                style={{ left: mark.x }}
              >
                {mark.label}
              </span>
            ))}
          {flags.map((one) => (
            <MarkChip key={one.mark.key} placed={one} top={24 + one.row * MARK_ROW} />
          ))}
        </div>
      </div>
    </div>
  );
}

function Track({
  row,
  width,
  scale,
  marks,
  hideEras,
  selected,
  onSelect,
  onZoomCluster,
}: {
  row: TrackRow;
  width: number;
  scale: TimelineView["scale"];
  marks: ScopeMark[];
  hideEras: boolean;
  selected: string | null;
  onSelect: (id: string) => void;
  onZoomCluster: (ids: string[], from: number, to: number) => void;
}) {
  const { calendar, events } = row;
  const byId = new Map(
    events.map((event) => [event.id, { event, span: eventSpan(calendar, event) }]),
  );
  const names = eraNames(calendar);
  const gap = dotGap(width);
  const dots = groupPoints(
    events.map(({ id }) => ({ id, x: dayToX(scale, byId.get(id)!.span.from) })),
    gap,
  ).filter(({ x }) => x > -gap && x < width + gap);

  return (
    <>
      <span aria-hidden className="bg-wiki-muted absolute inset-x-2 top-[22px] h-px opacity-50" />
      {!hideEras &&
        eraBands(calendar, scale, width).map((band) => {
          const left = Math.max(0, band.x);
          const right = Math.min(width, band.x + band.width);
          if (right <= left) return null;
          return (
            <span
              key={band.label + band.x}
              role="img"
              aria-label={es.timeline.lines.eraOf(band.label)}
              title={band.label}
              className="absolute top-[36px] h-2 rounded"
              style={{
                left: left + 1,
                width: Math.max(3, right - left - 2),
                background: `color-mix(in srgb, ${eraTone(names.indexOf(band.label))} 45%, transparent)`,
              }}
            />
          );
        })}
      {marks.map((mark) => {
        const x = dayToX(scale, mark.day);
        if (x < 0 || x > width) return null;
        return (
          <span
            key={mark.key}
            aria-hidden
            className="absolute inset-y-0 w-px opacity-60"
            style={{ left: x, background: markColor(mark) }}
          />
        );
      })}
      {dots.map(({ ids, x }) => {
        const { event } = byId.get(ids[0]!)!;
        const group = ids.length > 1;
        const hidden = ids.every((id) => byId.get(id)!.event.visibility === "gm");
        const label = group
          ? es.timeline.screen.cluster(ids.length)
          : `${event.title} · ${eventDateText(calendar, event)}`;
        const days = ids.map((id) => byId.get(id)!.span.from);
        return (
          <button
            key={ids[0]}
            type="button"
            aria-label={hidden ? `${label} · ${es.timeline.screen.gmOnly}` : label}
            title={label}
            onClick={() =>
              group ? onZoomCluster(ids, Math.min(...days), Math.max(...days)) : onSelect(event.id)
            }
            className="group absolute top-0 grid h-11 -translate-x-1/2 place-items-center"
            style={{ left: x, width: Math.max(24, gap) }}
          >
            <span
              className={`group-hover:bg-wiki-accent grid place-items-center rounded-full border-2 text-[10px] leading-none font-bold ${group ? "size-[18px]" : "size-[11px]"} ${
                ids.includes(selected ?? "")
                  ? "bg-wiki-accent border-wiki-bg"
                  : hidden
                    ? "border-wiki-gm bg-wiki-bg text-wiki-gm"
                    : "border-wiki-bg bg-wiki-text"
              }`}
              style={hidden ? undefined : { color: "var(--wiki-bg)" }}
            >
              {group && ids.length}
            </span>
          </button>
        );
      })}
    </>
  );
}
