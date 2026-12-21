"use client";

import {
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  useCallback,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { DateInput } from "@/components/calendar/date-input";
import { type Calendar, yearLength } from "@/engines/calendar";
import { eventSpan, type Scale, zoomAt } from "@/engines/timeline";
import { es } from "@/i18n/es";
import type { DateValue } from "@/lib/infobox/schema";
import type { ScopeMark } from "@/lib/timeline/partidas";
import { eventDateText, fitView, gesture, jumpScale, wheelAction } from "@/lib/timeline/view";
import type { CampaignScope, Lane, TimelineEvent } from "@/lib/timeline/types";
import { EventDetail } from "./event-detail";
import { TimelineCanvas } from "./timeline-canvas";
import { TimelineList } from "./timeline-list";

// Mirar eventos en el tiempo (la pantalla «Línea de tiempo» y la vista de una colección): lista o línea, moverse,
// acercar, «ir a fecha» y el detalle de un evento.

const text = es.timeline.screen;
export const timelineButton =
  "border-wiki-border hover:bg-wiki-hover rounded-wiki border px-3 py-1 text-sm aria-pressed:bg-wiki-panel aria-pressed:font-bold";

// una barra de desplazamiento que aparece (al abrir un grupo, por ejemplo) angosta el dibujo pero no cambia qué se ve
const SAME_WIDTH = 32;

/** Cuánto hay que mover el puntero para que sea arrastrar y no tocar. */
const DRAG = 5;

const NARROW = "(max-width: 767px)";
const subscribeNarrow = (onChange: () => void) => {
  const query = window.matchMedia(NARROW);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};
const readNarrow = () => window.matchMedia(NARROW).matches;
// en el servidor no se sabe el ancho: no se dibuja ninguna vista hasta saberlo
const unknownWidth = () => null;

type CalendarOf = (event: TimelineEvent) => Calendar;

// al cambiar de línea la pantalla empieza de cero, pero la vista elegida se recuerda (solo cambia en el navegador)
const NO_DAYS: number[] = [];

let rememberedMode: "list" | "canvas" | null = null;

export function useTimelineView(
  calendar: Calendar,
  events: TimelineEvent[],
  /** Días de las marcas (inicios y «hoy»): también entran en «ver todo». */
  markDays: number[] = NO_DAYS,
  calendarOf?: CalendarOf,
) {
  const narrow = useSyncExternalStore<boolean | null>(subscribeNarrow, readNarrow, unknownWidth);
  const [chosenMode, setChosenMode] = useState(() => rememberedMode);
  const mode = chosenMode ?? (narrow === null ? null : narrow ? "list" : "canvas");
  const [width, setWidth] = useState(0);
  // null: «ver todo», que se recalcula con el ancho
  const [chosenScale, setScale] = useState<Scale | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [cluster, setCluster] = useState<string[] | null>(null);
  const [jump, setJump] = useState<DateValue | null>(null);
  const list = useRef<HTMLDivElement>(null);

  const spans = useMemo(
    () => [
      ...events.map((event) => ({
        id: event.id,
        ...eventSpan(calendarOf?.(event) ?? calendar, event),
      })),
      ...markDays.map((day, index) => ({ id: `mark${index}`, from: day, to: day })),
    ],
    [calendar, events, markDays, calendarOf],
  );
  const fit = useMemo(
    () => fitView(spans, width, yearLength(calendar.config)),
    [spans, width, calendar],
  );
  const scale = chosenScale ?? fit;
  // si cambia la escala, la lista de un grupo ya no corresponde
  const change = useCallback(
    (next: (current: Scale) => Scale) => {
      setCluster(null);
      setScale((current) => next(current ?? fit));
    },
    [fit],
  );
  const lastWidth = useRef(0);

  // Ancho y rueda: la rueda se escucha a mano porque React no deja frenar el desplazamiento de la página
  const viewport = useCallback(
    (node: HTMLDivElement | null) => {
      if (!node) return;
      const measure = () => {
        const next = node.clientWidth;
        // Oculta (pantalla en espera) o sin medir todavía: el ancho 0 no sirve, se conserva el último y se espera
        // al próximo aviso. Con 0 el lienzo no se dibuja.
        if (next === 0 && lastWidth.current > 0) return;
        // se compara con el último ancho que contó: achicar de a poco también suma
        if (Math.abs(next - lastWidth.current) > SAME_WIDTH) {
          setCluster(null);
          lastWidth.current = next;
        }
        setWidth(next);
      };
      // Se mide ya (sin esperar al primer aviso del observador) y después en cada cambio de tamaño
      measure();
      const observer = new ResizeObserver(measure);
      observer.observe(node);
      const onWheel = (event: WheelEvent) => {
        event.preventDefault();
        const action = wheelAction(event);
        // el navegador, con Shift, desplazaría de costado: la página se mueve a mano
        if (action.kind === "page") {
          node.closest("[data-panel-scroll]")?.scrollBy(0, action.pixels);
          return;
        }
        const x = event.clientX - node.getBoundingClientRect().left;
        change((current) =>
          action.kind === "pan"
            ? gesture(current, [{ x }], [{ x: x - action.pixels }])
            : zoomAt(current, x, action.factor),
        );
      };
      node.addEventListener("wheel", onWheel, { passive: false });
      // con `touch-pan-y` el navegador se quedaría con un pellizco vertical (lo toma por desplazamiento): con dos
      // dedos se frena; con uno la página se sigue desplazando
      const onTouch = (event: TouchEvent) => {
        if (event.touches.length > 1 && event.cancelable) event.preventDefault();
      };
      node.addEventListener("touchstart", onTouch, { passive: false });
      node.addEventListener("touchmove", onTouch, { passive: false });
      return () => {
        observer.disconnect();
        node.removeEventListener("wheel", onWheel);
        node.removeEventListener("touchstart", onTouch);
        node.removeEventListener("touchmove", onTouch);
      };
    },
    [change],
  );

  // Arrastrar con un dedo o el ratón, pellizcar con dos
  const pointers = useRef(new Map<number, { x: number; y: number; start: number }>());
  const dragged = useRef(false);
  const localPoint = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    if (pointers.current.size === 0) dragged.current = false;
    const point = localPoint(event);
    pointers.current.set(event.pointerId, { ...point, start: point.x });
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const pointer = pointers.current.get(event.pointerId);
    if (!pointer) return;
    const { x, y } = localPoint(event);
    if (!dragged.current) {
      if (pointers.current.size < 2 && Math.abs(x - pointer.start) < DRAG) return;
      dragged.current = true;
    }
    // recién ahora se captura: capturar al apoyar le robaría el clic a los eventos
    event.currentTarget.setPointerCapture(event.pointerId);
    const before = Array.from(pointers.current.values());
    pointers.current.set(event.pointerId, { ...pointer, x, y });
    const after = Array.from(pointers.current.values());
    change((current) => gesture(current, before, after));
  };
  const onPointerEnd = (event: PointerEvent) => {
    pointers.current.delete(event.pointerId);
  };
  const onClickCapture = (event: MouseEvent) => {
    // al soltar después de arrastrar no se abre nada (con el teclado, detail es 0)
    if (!dragged.current || event.detail === 0) return;
    event.stopPropagation();
    event.preventDefault();
  };

  const select = (id: string | null) => {
    setSelected(id);
    setCluster(null);
  };

  const zoomCluster = (ids: string[], from: number, to: number) => {
    const next = fitView([{ id: "", from, to }], width);
    // si ya no se puede acercar más, se listan para elegir
    if (next.daysPerPixel < scale.daysPerPixel * 0.9) {
      setScale(next);
      setCluster(null);
    } else {
      setSelected(null);
      setCluster(ids);
    }
  };

  const zoom = (factor: number) => change((current) => zoomAt(current, width / 2, factor));
  const showAll = () => {
    setCluster(null);
    setScale(null);
  };

  const setMode = (next: "list" | "canvas") => {
    rememberedMode = next;
    setCluster(null);
    setChosenMode(next);
  };

  const goTo = (value: DateValue) => {
    setJump(value);
    const { day } = value;
    if (day === null) return;
    if (mode === "canvas") {
      setCluster(null);
      setScale(jumpScale(calendar, { ...value, day }, width));
      return;
    }
    const items = Array.from(list.current?.querySelectorAll<HTMLElement>("[data-day]") ?? []);
    const target = items.find((item) => Number(item.dataset.day) >= day) ?? items.at(-1);
    target?.scrollIntoView({ block: "center" });
  };
  const toggleJump = () => setJump(jump ? null : { day: null, precision: "year" });

  return {
    mode,
    setMode,
    width,
    scale,
    zoom,
    showAll,
    jump,
    toggleJump,
    goTo,
    selected,
    select,
    cluster,
    zoomCluster,
    list,
    viewport,
    pointerHandlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: onPointerEnd,
      onPointerCancel: onPointerEnd,
      onPointerLeave: onPointerEnd,
      onClickCapture,
    },
  };
}

type TimelineView = ReturnType<typeof useTimelineView>;

/** Lista o línea, «ir a fecha» y los botones de zoom. */
export function TimelineControls({ view }: { view: TimelineView }) {
  const { mode, setMode, jump, toggleJump, zoom, showAll } = view;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div role="group" aria-label={text.view} className="flex gap-1">
        {(["list", "canvas"] as const).map((one) => (
          <button
            key={one}
            type="button"
            aria-pressed={mode === one}
            onClick={() => setMode(one)}
            className={timelineButton}
          >
            {text.modes[one]}
          </button>
        ))}
      </div>
      <button
        type="button"
        aria-expanded={jump !== null}
        onClick={toggleJump}
        className={timelineButton}
      >
        {es.calendar.screen.goTo}
      </button>
      {mode === "canvas" && (
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            aria-label={text.zoomOut}
            onClick={() => zoom(2)}
            className={timelineButton}
          >
            −
          </button>
          <button
            type="button"
            aria-label={text.zoomIn}
            onClick={() => zoom(0.5)}
            className={timelineButton}
          >
            +
          </button>
          <button type="button" onClick={showAll} className={timelineButton}>
            {text.fit}
          </button>
          {/* sin rueda (pantallas angostas) no hace falta */}
          <span className="text-wiki-muted hidden text-xs pane-md:inline">{text.wheelHint}</span>
        </div>
      )}
    </div>
  );
}

export function TimelineJump({ view, calendar }: { view: TimelineView; calendar: Calendar }) {
  if (!view.jump) return null;
  return (
    <div className="max-w-xs">
      <DateInput calendar={calendar} value={view.jump} onChange={view.goTo} />
    </div>
  );
}

/** Los eventos, como lista o dibujados según lo elegido. */
export function TimelineBody({
  view,
  calendar,
  lanes,
  events,
  listHeader,
  marked,
  onToggle,
  onFilter,
  marks,
  calendarOf,
  laneHeader,
  hideEras,
  hideLaneFilter,
}: {
  view: TimelineView;
  calendar: Calendar;
  lanes: Lane[];
  events: TimelineEvent[];
  /** Va arriba de la lista (cambiar varios a la vez). */
  listHeader?: ReactNode;
  marked?: ReadonlySet<string> | undefined;
  onToggle?: ((id: string) => void) | undefined;
  onFilter?: (() => void) | undefined;
  /** Inicios de campaña y «hoy» que se dibujan. */
  marks?: ScopeMark[] | undefined;
  calendarOf?: CalendarOf | undefined;
  /** Qué va arriba de cada fila en lugar del nombre del carril. */
  laneHeader?: ((lane: Lane) => ReactNode) | undefined;
  hideEras?: boolean | undefined;
  hideLaneFilter?: boolean | undefined;
}) {
  const { mode, width, scale, select, zoomCluster, list, viewport, pointerHandlers } = view;
  if (mode === null) return null;
  if (mode === "list") {
    return (
      <div ref={list} className="flex flex-col gap-3">
        {listHeader}
        <TimelineList
          calendar={calendar}
          lanes={lanes}
          events={events}
          onSelect={select}
          selected={marked}
          onToggle={onToggle}
          onFilter={onFilter}
          marks={marks}
          calendarOf={calendarOf}
          hideLaneFilter={hideLaneFilter}
        />
      </div>
    );
  }
  return (
    <div
      ref={viewport}
      {...pointerHandlers}
      className="border-wiki-border bg-wiki-canvas rounded-wiki cursor-grab touch-pan-y overflow-clip border select-none active:cursor-grabbing"
    >
      {width > 0 && (
        <TimelineCanvas
          calendar={calendar}
          lanes={lanes}
          events={events}
          scale={scale}
          width={width}
          marks={marks}
          calendarOf={calendarOf}
          laneHeader={laneHeader}
          hideEras={hideEras}
          onSelect={select}
          onZoomCluster={zoomCluster}
        />
      )}
    </div>
  );
}

/** El grupo abierto («3 eventos») y el detalle del evento elegido. */
export function TimelinePanels({
  view,
  calendar,
  lanes,
  events,
  worldSlug,
  onEdit,
  partidas,
  journalEntries,
  calendarOf,
}: {
  view: TimelineView;
  calendar: Calendar;
  calendarOf?: CalendarOf | undefined;
  lanes: Lane[];
  events: TimelineEvent[];
  worldSlug: string;
  onEdit?: ((event: TimelineEvent) => void) | undefined;
  /** Solo para el GM: copiar un evento a otras partidas o convertirlo en historia común. */
  partidas?: { campaigns: CampaignScope[]; events: TimelineEvent[] } | undefined;
  journalEntries?: { id: string; title: string }[] | undefined;
}) {
  const { selected, select, cluster } = view;
  const open = events.find((event) => event.id === selected);
  const grouped = cluster ? events.filter((event) => cluster.includes(event.id)) : [];
  return (
    <>
      {grouped.length > 0 && (
        <section
          aria-label={text.cluster(grouped.length)}
          className="border-wiki-border bg-wiki-panel rounded-wiki sticky inset-x-0 bottom-2 z-20 flex max-h-64 flex-col gap-1 overflow-y-auto border p-2 shadow-2xl"
        >
          {grouped.map((event) => (
            <button
              key={event.id}
              type="button"
              onClick={() => select(event.id)}
              className="hover:bg-wiki-hover rounded-wiki px-2 py-1 text-left text-sm"
            >
              {event.title} · {eventDateText(calendarOf?.(event) ?? calendar, event)}
            </button>
          ))}
        </section>
      )}

      {open && (
        <EventDetail
          calendar={calendarOf?.(open) ?? calendar}
          lanes={lanes}
          event={open}
          worldSlug={worldSlug}
          onClose={() => select(null)}
          journalEntries={journalEntries}
          onEdit={onEdit ? () => onEdit(open) : undefined}
          partidas={partidas}
        />
      )}
    </>
  );
}
