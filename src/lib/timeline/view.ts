import { type Calendar, eraOf, formatDate, type Precision, toDate } from "@/engines/calendar";
import { eventSpan, fitScale, type Scale, type Span, zoomAt } from "@/engines/timeline";
import type { DateValue } from "@/lib/infobox/schema";
import type { Lane, LaneColor, TimelineEvent } from "./types";

// Lo que la pantalla de la línea de tiempo calcula sin React.

type Source = Pick<Calendar, "epochDay" | "config">;

/** El color es parte del dato (el carril rojo es rojo en cualquier tema), como las lunas. */
export const laneFills: Record<LaneColor, string> = {
  plata: "#b8c2cc",
  rojo: "#d9483b",
  azul: "#4a86d9",
  verde: "#4ca36a",
  violeta: "#9a6bd1",
  dorado: "#d9a52b",
};

/** La fecha de un evento según su precisión; con fin, «inicio – fin» si se leen distinto. */
export function eventDateText(
  calendar: Source,
  event: { startDay: number; endDay: number | null; precision: Precision },
): string {
  const { from, to } = eventSpan(calendar, event);
  const start = formatDate(calendar, from, event.precision);
  const end = formatDate(calendar, to, event.precision);
  return start === end ? start : `${start} – ${end}`;
}

export function eraName(calendar: Source, day: number): string | null {
  return eraOf(calendar.config, toDate(calendar, day).year).era?.name ?? null;
}

/** El lugar que ocupa el título de un evento corto a la derecha de su marca. */
const TITLE = 120;

/** «Ver todo»: deja a la derecha el lugar del título del último evento. */
export function fitView(spans: Span[], width: number, yearDays?: number): Scale {
  return fitScale(spans, width > 2 * TITLE ? width - TITLE : width, yearDays);
}

/** Días de alrededor que se muestran al ir a un día suelto. */
const AROUND = 15;

/** «Ir a fecha»: el año o el mes pedido a lo ancho; un día, con dos semanas a cada lado. */
export function jumpScale(
  calendar: Source,
  value: DateValue & { day: number },
  width: number,
): Scale {
  const span = eventSpan(calendar, {
    startDay: value.day,
    endDay: null,
    precision: value.precision,
  });
  const pad = value.precision === "day" ? AROUND : 0;
  return fitScale([{ id: "", from: span.from - pad, to: span.to + pad }], width);
}

type Point = { x: number; y?: number };

/** Con los dedos más juntos que esto, un temblor cambiaría mucho el zoom. */
const MIN_SPREAD = 30;

const middle = ([a, b]: Point[]) => (b ? (a!.x + b.x) / 2 : (a?.x ?? 0));
const spread = ([a, b]: Point[]) => (a && b ? Math.hypot(a.x - b.x, (a.y ?? 0) - (b.y ?? 0)) : 0);

/** Un paso de arrastre (un dedo) o de pellizco (dos). */
export function gesture(scale: Scale, before: Point[], after: Point[]): Scale {
  const is = middle(after);
  const moved = { ...scale, fromDay: scale.fromDay - (is - middle(before)) * scale.daysPerPixel };
  const from = spread(before);
  const to = spread(after);
  return from >= MIN_SPREAD && to >= MIN_SPREAD ? zoomAt(moved, is, from / to) : moved;
}

/** Lo más que cuenta de cada paso de la rueda con Ctrl. */
const CTRL_STEP = 25;

type Wheel = {
  deltaX: number;
  deltaY: number;
  deltaMode: number;
  shiftKey: boolean;
  ctrlKey: boolean;
};

/** Qué hace la rueda sobre la línea: acercar, desplazarla de costado o (con Shift) mover la página. */
export function wheelAction(
  event: Wheel,
):
  | { kind: "zoom"; factor: number }
  | { kind: "pan"; pixels: number }
  | { kind: "page"; pixels: number } {
  // deltaMode 1: líneas en vez de píxeles
  const unit = event.deltaMode === 1 ? 16 : 1;
  // con Shift algunos sistemas mandan la rueda como horizontal
  if (event.shiftKey) return { kind: "page", pixels: (event.deltaY || event.deltaX) * unit };
  if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
    return { kind: "pan", pixels: event.deltaX * unit };
  }
  const delta = event.deltaY * unit;
  if (!event.ctrlKey) return { kind: "zoom", factor: Math.exp(delta * 0.002) };
  // el pellizco del panel táctil llega como rueda con Ctrl y pasos chicos; una muesca de ratón con Ctrl es mucho
  // más grande y se recorta
  const pinch = Math.max(-CTRL_STEP, Math.min(CTRL_STEP, delta));
  return { kind: "zoom", factor: Math.exp(pinch * 0.01) };
}

/** Los carriles con los tramos de sus eventos; al final, los que no tienen carril. */
export function laneRows(
  calendar: Source,
  lanes: Lane[],
  events: TimelineEvent[],
  /** Cuando cada evento se fecha con su calendario (todas en paralelo). */
  calendarOf?: (event: TimelineEvent) => Source,
): { lane: Lane | undefined; spans: Span[] }[] {
  const byLane = new Map<string, Span[]>(lanes.map((lane) => [lane.id, []]));
  const loose: Span[] = [];
  for (const event of events) {
    const own = byLane.get(event.laneId ?? "") ?? loose;
    own.push({ id: event.id, ...eventSpan(calendarOf?.(event) ?? calendar, event) });
  }
  const rows: { lane: Lane | undefined; spans: Span[] }[] = lanes.map((lane) => ({
    lane,
    spans: byLane.get(lane.id)!,
  }));
  if (loose.length > 0 || lanes.length === 0) rows.push({ lane: undefined, spans: loose });
  return rows;
}
