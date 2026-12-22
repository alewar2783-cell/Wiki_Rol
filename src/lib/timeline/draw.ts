import {
  dayToX,
  type EraBand,
  type Placed,
  type Scale,
  type Span,
  stackPills,
  type Tick,
} from "@/engines/timeline";
import type { ScopeMark } from "./partidas";
import type { TimelineEvent } from "./types";

// Las medidas del dibujo de la línea de tiempo (pastillas, eras y marcas), sin React.

/** El ancho aproximado de un texto chico en negrita: alcanza para apilar sin medir en pantalla. */
const LETTER = 6.8;
export const textWidth = (text: string) => text.length * LETTER;

const MAX_PILL = 240;
/** Un grupo («12 eventos») tiene que entrar en el lugar de la pastilla a la que se sumó. */
const MIN_PILL = 116;
/** El aire entre una etiqueta y el borde del dibujo. */
const EDGE = 8;

/** Cerca del borde la etiqueta se corre para que se lea entera; su hilo sigue en `x`. */
function inside(x: number, size: number, width: number): number {
  // fuera de la vista se queda en su lugar: así se va con el eje
  if (x < 0 || x > width || size + 2 * EDGE > width) return x;
  return Math.min(width - size / 2 - EDGE, Math.max(size / 2 + EDGE, x));
}

const shown = (one: Placed, width: number) =>
  one.center + one.size / 2 > 0 && one.center - one.size / 2 < width;

/** Las pastillas de los eventos, apiladas sobre el eje; las que no entran en `rows` filas se agrupan. */
export function placeEvents(
  events: { event: Pick<TimelineEvent, "id" | "title" | "playthroughName">; span: Span }[],
  scale: Scale,
  width: number,
  rows: number,
): Placed[] {
  const pills = events.map(({ event, span }) => {
    const label = event.title + (event.playthroughName ? ` · ${event.playthroughName}` : "");
    const size = Math.min(MAX_PILL, Math.max(MIN_PILL, textWidth(label) + 44));
    const start = dayToX(scale, span.from);
    const end = dayToX(scale, span.to);
    // un tramo que viene de antes se nombra en lo que se ve de él
    const x = start < 0 && end > 0 ? Math.min(end, size / 2 + EDGE) : start;
    return { id: event.id, x, center: inside(x, size, width), size };
  });
  return stackPills(pills, rows).filter((one) => shown(one, width));
}

export type PlacedMark = Placed & { mark: ScopeMark };

/** Los nombres de las marcas (inicios y «hoy»), cada uno en una fila donde no pisa a otro. */
export function placeMarks(
  marks: ScopeMark[],
  labelOf: (mark: ScopeMark) => string,
  scale: Scale,
  width: number,
): PlacedMark[] {
  const visible = marks.filter((mark) => {
    const x = dayToX(scale, mark.day);
    return x >= 0 && x <= width;
  });
  const pills = visible.map((mark) => {
    const x = dayToX(scale, mark.day);
    const size = Math.min(MAX_PILL, textWidth(labelOf(mark)) + 40);
    return { id: mark.key, x, center: inside(x, size, width), size };
  });
  return stackPills(pills, Infinity).map((one) => ({
    ...one,
    mark: visible.find((mark) => mark.key === one.ids[0])!,
  }));
}

export type PlacedEra = {
  label: string;
  left: number;
  width: number;
  row: number;
  /** El nombre no entra en la barra: va a su derecha. */
  short: boolean;
  /** Para alternar el color: no cambia al desplazarse. */
  index: number;
};

/** Las eras, recortadas a lo que se ve. La que es muy corta para su nombre lo lleva al lado y la siguiente baja una fila. */
export function placeEras(bands: EraBand[], labels: string[], width: number): PlacedEra[] {
  const ends: number[] = [];
  return bands.flatMap((band) => {
    const left = Math.max(0, band.x);
    const right = Math.min(width, band.x + band.width);
    if (right <= left) return [];
    const short = right - left < textWidth(band.label) + 24;
    const end = short ? right + 8 + textWidth(band.label) : right;
    const free = ends.findIndex((taken) => taken <= left + 1);
    const row = free < 0 ? ends.length : free;
    ends[row] = end;
    return [
      {
        label: band.label,
        left,
        width: right - left,
        row,
        short,
        index: labels.indexOf(band.label),
      },
    ];
  });
}

/** Las marcas del eje cuyo número entra sin pisar al anterior ni salirse. */
export function readableTicks(ticks: Tick[], width: number): Tick[] {
  let end = 0;
  return ticks.filter(({ x, label }) => {
    const half = textWidth(label) / 2;
    if (x - half < end || x + half > width) return false;
    end = x + half + 6;
    return true;
  });
}

/** Las rayitas entre dos marcas del eje: cinco partes iguales. */
export function minorTicks(ticks: Tick[], width: number): number[] {
  return ticks.flatMap(({ x }, index) => {
    const next = ticks[index + 1];
    if (!next) return [];
    return [1, 2, 3, 4]
      .map((part) => x + ((next.x - x) * part) / 5)
      .filter((at) => at > 0 && at < width);
  });
}

/** El nombre de un grupo: si todos sus eventos son de la misma partida, la dice. */
export function groupName(events: Pick<TimelineEvent, "playthroughName">[]): string | null {
  const name = events[0]?.playthroughName ?? null;
  return name !== null && events.every((event) => event.playthroughName === name) ? name : null;
}
