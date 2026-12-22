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
import { CornersOutIcon } from "@/components/icons/corners-out";
import { CrosshairIcon } from "@/components/icons/crosshair";
import type { IconComponent } from "@/components/icons/icon";
import { ListBulletsIcon } from "@/components/icons/list-bullets";
import { MinusIcon } from "@/components/icons/minus";
import { PlusIcon } from "@/components/icons/plus";
import { TrendUpIcon } from "@/components/icons/trend-up";
import { type Calendar, yearLength } from "@/engines/calendar";
import { eventSpan, type Scale, zoomAt } from "@/engines/timeline";
import { es } from "@/i18n/es";
import type { DateValue } from "@/lib/infobox/schema";
import type { ScopeMark } from "@/lib/timeline/partidas";
import { eventDateText, fitView, gesture, jumpScale, wheelAction } from "@/lib/timeline/view";
import type { CampaignScope, Lane, TimelineEvent } from "@/lib/timeline/types";
import { EventDetail } from "./event-detail";
import { dotted, TimelineCanvas } from "./timeline-canvas";
import { TimelineList } from "./timeline-list";

// Mirar eventos en el tiempo (la pantalla «Línea de tiempo» y la vista de una colección): lista o línea, moverse,
// acercar, «ir a fecha» y el detalle de un evento.

const text = es.timeline.screen;
/** Los botones de las barras de la línea de tiempo: 36 px, 44 en un celular. */
export const toolButton =
  "text-wiki-muted hover:bg-wiki-hover hover:text-wiki-text aria-pressed:bg-wiki-selected aria-pressed:text-wiki-text aria-expanded:text-wiki-text rounded-wiki grid size-11 shrink-0 place-items-center md:size-9";
/** La caja de una barra que flota sobre el lienzo. */
export const toolBox = "border-wiki-glass-line bg-wiki-glass-strong flex rounded-[14px] border p-1";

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
  const [height, setHeight] = useState(0);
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
        setHeight(node.clientHeight);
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
          const own = node.scrollHeight > node.clientHeight ? node : null;
          (own ?? node.closest("[data-panel-scroll]"))?.scrollBy(0, action.pixels);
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
  const pointers = useRef(
    new Map<number, { x: number; y: number; start: { x: number; y: number } }>(),
  );
  const dragged = useRef(false);
  const localPoint = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    if (pointers.current.size === 0) dragged.current = false;
    const point = localPoint(event);
    pointers.current.set(event.pointerId, { ...point, start: point });
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const pointer = pointers.current.get(event.pointerId);
    if (!pointer) return;
    const { x, y } = localPoint(event);
    // con el ratón también se arrastra hacia arriba y abajo; con el dedo, de eso se encarga el navegador
    const mouse = event.pointerType === "mouse";
    if (!dragged.current) {
      const moved = Math.max(
        Math.abs(x - pointer.start.x),
        mouse ? Math.abs(y - pointer.start.y) : 0,
      );
      if (pointers.current.size < 2 && moved < DRAG) return;
      dragged.current = true;
    }
    // recién ahora se captura: capturar al apoyar le robaría el clic a los eventos
    event.currentTarget.setPointerCapture(event.pointerId);
    if (mouse) event.currentTarget.scrollTop -= y - pointer.y;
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
    height,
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

export type TimelineView = ReturnType<typeof useTimelineView>;

const MODES: { id: "canvas" | "list"; icon: IconComponent }[] = [
  { id: "canvas", icon: TrendUpIcon },
  { id: "list", icon: ListBulletsIcon },
];

/** Verla dibujada o como lista. */
export function ModeButtons({ view }: { view: TimelineView }) {
  return (
    <div role="group" aria-label={text.view} className="flex gap-0.5">
      {MODES.map(({ id, icon: Icon }) => (
        <button
          key={id}
          type="button"
          aria-label={text.modes[id]}
          title={text.modes[id]}
          aria-pressed={view.mode === id}
          onClick={() => view.setMode(id)}
          className={toolButton}
        >
          <Icon size={18} />
        </button>
      ))}
    </div>
  );
}

/** Acercar, alejar y «ver todo». */
export function ZoomButtons({ view }: { view: TimelineView }) {
  const buttons = [
    { label: text.zoomIn, icon: PlusIcon, act: () => view.zoom(0.5) },
    { label: text.zoomOut, icon: MinusIcon, act: () => view.zoom(2) },
    { label: text.fit, icon: CornersOutIcon, act: view.showAll },
  ];
  return buttons.map(({ label, icon: Icon, act }) => (
    <button
      key={label}
      type="button"
      aria-label={label}
      title={label === text.fit ? label : `${label}. ${text.wheelHint}`}
      onClick={act}
      className={toolButton}
    >
      <Icon size={18} />
    </button>
  ));
}

export const ToolSeparator = () => (
  <span aria-hidden className="bg-wiki-line mx-1 h-5 w-px shrink-0 self-center" />
);

/** La barra de una línea que no ocupa todo el panel: lista o línea, «ir a fecha» y el zoom. */
export function TimelineControls({ view }: { view: TimelineView }) {
  const { mode, jump, toggleJump } = view;
  return (
    <div className={`${toolBox} w-max max-w-full items-center`}>
      <ModeButtons view={view} />
      <ToolSeparator />
      <button
        type="button"
        aria-label={es.calendar.screen.goTo}
        title={es.calendar.screen.goTo}
        aria-expanded={jump !== null}
        onClick={toggleJump}
        className={toolButton}
      >
        <CrosshairIcon size={18} />
      </button>
      {mode === "canvas" && (
        <>
          <ToolSeparator />
          <ZoomButtons view={view} />
        </>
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
  hideEras,
  hideLaneFilter,
  fill = false,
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
  hideEras?: boolean | undefined;
  hideLaneFilter?: boolean | undefined;
  /** Ocupa toda la caja que lo contiene, con las barras flotando encima. */
  fill?: boolean;
}) {
  const {
    mode,
    width,
    height,
    scale,
    selected,
    select,
    zoomCluster,
    list,
    viewport,
    pointerHandlers,
  } = view;
  if (mode === null) return null;
  if (mode === "list") {
    return (
      <div
        ref={list}
        className={
          fill
            ? "absolute inset-0 flex flex-col gap-3 overflow-y-auto px-3 pt-16 pb-24 md:px-6"
            : "flex flex-col gap-3"
        }
      >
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
      style={{ background: `${dotted}, var(--wiki-bg)` }}
      className={`cursor-grab touch-pan-y select-none active:cursor-grabbing ${
        fill
          ? "absolute inset-0 overflow-x-hidden overflow-y-auto"
          : "border-wiki-glass-line overflow-clip rounded-[14px] border"
      }`}
    >
      {width > 0 && (
        <TimelineCanvas
          calendar={calendar}
          lanes={lanes}
          events={events}
          scale={scale}
          width={width}
          height={fill ? height : 0}
          marks={marks}
          selected={selected}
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
  floating = false,
}: {
  view: TimelineView;
  calendar: Calendar;
  /** Van en una columna que flota sobre el lienzo, no pegados abajo. */
  floating?: boolean;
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
          className={`wiki-float z-20 flex max-h-64 shrink-0 flex-col gap-0.5 overflow-y-auto p-1.5 ${floating ? "" : "sticky inset-x-0 bottom-2"}`}
        >
          {grouped.map((event) => (
            <button
              key={event.id}
              type="button"
              onClick={() => select(event.id)}
              className="hover:bg-wiki-hover rounded-wiki min-h-11 px-2 py-1 text-left text-sm md:min-h-8"
            >
              {event.title}
              <span className="text-wiki-muted">
                {" · "}
                {eventDateText(calendarOf?.(event) ?? calendar, event)}
              </span>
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
          floating={floating}
          journalEntries={journalEntries}
          onEdit={onEdit ? () => onEdit(open) : undefined}
          partidas={partidas}
        />
      )}
    </>
  );
}
