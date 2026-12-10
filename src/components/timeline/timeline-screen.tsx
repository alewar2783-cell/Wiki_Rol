"use client";

import { useRouter } from "next/navigation";
import {
  type MouseEvent,
  type PointerEvent,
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
import { type EventInitial, initialFrom } from "@/lib/timeline/form";
import { eventDateText, fitView, gesture, jumpScale, wheelAction } from "@/lib/timeline/view";
import type { Timeline, TimelineInfo } from "@/lib/timeline/types";
import type { AudienceGroups } from "@/lib/visibility";
import type { ExpansionOption } from "@/server/queries/expansions";
import { BulkVisibility } from "./bulk-visibility";
import { EventDetail } from "./event-detail";
import { EventForm } from "./event-form";
import { TimelineCanvas } from "./timeline-canvas";
import { TimelineList } from "./timeline-list";
import { TimelineSettings } from "./timeline-settings";

const text = es.timeline.screen;
const field = "border-wiki-border bg-wiki-canvas rounded-wiki min-w-0 border px-2 py-1 text-sm";
const button =
  "border-wiki-border hover:bg-wiki-hover rounded-wiki border px-3 py-1 text-sm aria-pressed:bg-wiki-panel aria-pressed:font-bold";

/** Lo que necesita la edición: solo llega al GM, y no cuando «ve como» otro. */
export type TimelineEditing = {
  calendars: Calendar[];
  groups: AudienceGroups;
  expansions: ExpansionOption[];
};

// una barra de desplazamiento que aparece (al abrir un grupo, por ejemplo) angosta el dibujo pero no cambia qué se ve
const SAME_WIDTH = 32;

// al abrir el formulario se lo trae a la vista (puede haberse abierto desde un detalle de más abajo)
const reveal = (node: HTMLDivElement | null) => node?.scrollIntoView({ block: "nearest" });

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

// al cambiar de línea la pantalla empieza de cero, pero la vista elegida se recuerda (solo cambia en el navegador)
let rememberedMode: "list" | "canvas" | null = null;

// La pantalla «Línea de tiempo»: elegir línea, verla como lista o dibujada, moverse y ver el detalle de un evento.
export function TimelineScreen({
  worldSlug,
  timelines,
  calendar,
  data,
  editing,
  journalEntries,
}: {
  worldSlug: string;
  timelines: TimelineInfo[];
  calendar: Calendar;
  data: Timeline;
  editing?: TimelineEditing | undefined;
  /** Solo para el jugador que puede pedir información desde un «???». */
  journalEntries?: { id: string; title: string }[] | undefined;
}) {
  const router = useRouter();
  const { lanes, events } = data;
  const narrow = useSyncExternalStore<boolean | null>(subscribeNarrow, readNarrow, unknownWidth);
  const [chosenMode, setMode] = useState(() => rememberedMode);
  const mode = chosenMode ?? (narrow === null ? null : narrow ? "list" : "canvas");
  const [width, setWidth] = useState(0);
  // null: «ver todo», que se recalcula con el ancho
  const [chosenScale, setScale] = useState<Scale | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [cluster, setCluster] = useState<string[] | null>(null);
  const [jump, setJump] = useState<DateValue | null>(null);
  const [form, setForm] = useState<EventInitial | null>(null);
  const [settings, setSettings] = useState(false);
  const [marked, setMarked] = useState<ReadonlySet<string>>(new Set());
  const list = useRef<HTMLDivElement>(null);

  const spans = useMemo(
    () => events.map((event) => ({ id: event.id, ...eventSpan(calendar, event) })),
    [calendar, events],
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
      const observer = new ResizeObserver(() => {
        const next = node.clientWidth;
        // se compara con el último ancho que contó: achicar de a poco también suma
        if (Math.abs(next - lastWidth.current) > SAME_WIDTH) {
          setCluster(null);
          lastWidth.current = next;
        }
        setWidth(next);
      });
      observer.observe(node);
      const onWheel = (event: WheelEvent) => {
        event.preventDefault();
        const action = wheelAction(event);
        // el navegador, con Shift, desplazaría de costado: la página se mueve a mano
        if (action.kind === "page") {
          window.scrollBy(0, action.pixels);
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

  const openForm = (initial: EventInitial) => {
    select(null);
    setForm(initial);
  };
  const toggle = (id: string) =>
    setMarked((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  // un evento borrado deja de estar marcado
  const markedIds = events.filter((event) => marked.has(event.id)).map((event) => event.id);

  const open = events.find((event) => event.id === selected);
  const grouped = cluster && events.filter((event) => cluster.includes(event.id));

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex max-w-full min-w-0 items-center gap-2 text-sm">
          {text.picker}
          <select
            value={data.timeline.id}
            onChange={(event) => router.push(`/w/${worldSlug}/linea?linea=${event.target.value}`)}
            className={field}
          >
            {timelines.map((one) => (
              <option key={one.id} value={one.id}>
                {one.name}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label={text.view} className="flex gap-1">
            {(["list", "canvas"] as const).map((one) => (
              <button
                key={one}
                type="button"
                aria-pressed={mode === one}
                onClick={() => {
                  rememberedMode = one;
                  setCluster(null);
                  setMode(one);
                }}
                className={button}
              >
                {text.modes[one]}
              </button>
            ))}
          </div>
          <button
            type="button"
            aria-expanded={jump !== null}
            onClick={() => setJump(jump ? null : { day: null, precision: "year" })}
            className={button}
          >
            {es.calendar.screen.goTo}
          </button>
          {mode === "canvas" && (
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                aria-label={text.zoomOut}
                onClick={() => zoom(2)}
                className={button}
              >
                −
              </button>
              <button
                type="button"
                aria-label={text.zoomIn}
                onClick={() => zoom(0.5)}
                className={button}
              >
                +
              </button>
              <button type="button" onClick={showAll} className={button}>
                {text.fit}
              </button>
              {/* sin rueda (pantallas angostas) no hace falta */}
              <span className="text-wiki-muted hidden text-xs md:inline">{text.wheelHint}</span>
            </div>
          )}
        </div>
      </div>

      {editing && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => openForm({ timelineId: data.timeline.id })}
            className={button}
          >
            {es.timeline.edit.newEvent}
          </button>
          <button
            type="button"
            aria-expanded={settings}
            onClick={() => setSettings(!settings)}
            className={button}
          >
            {es.timeline.edit.settings}
          </button>
        </div>
      )}

      {editing && settings && (
        <TimelineSettings
          worldSlug={worldSlug}
          timelines={timelines}
          calendars={editing.calendars}
          groups={editing.groups}
          current={{ timeline: data.timeline, lanes }}
        />
      )}

      {editing && form && (
        <div key={form.id ?? "new"} ref={reveal} className="scroll-my-16">
          <EventForm
            worldSlug={worldSlug}
            timelines={[data.timeline]}
            calendars={editing.calendars}
            lanes={{ [data.timeline.id]: lanes }}
            groups={editing.groups}
            expansions={editing.expansions}
            initial={form}
            onDone={() => setForm(null)}
          />
        </div>
      )}

      {data.timeline.description && (
        <p className="text-wiki-muted text-sm break-words">{data.timeline.description}</p>
      )}

      {jump && (
        <div className="max-w-xs">
          <DateInput calendar={calendar} value={jump} onChange={goTo} />
        </div>
      )}

      {events.length === 0 ? (
        <p className="text-wiki-muted">{text.noEvents}</p>
      ) : mode === null ? null : mode === "list" ? (
        <div ref={list} className="flex flex-col gap-3">
          {editing && markedIds.length > 0 && (
            <BulkVisibility
              worldSlug={worldSlug}
              ids={markedIds}
              groups={editing.groups}
              hiddenLine={data.timeline.visibility === "gm"}
              onClear={() => setMarked(new Set())}
            />
          )}
          <TimelineList
            calendar={calendar}
            lanes={lanes}
            events={events}
            onSelect={select}
            selected={marked}
            onToggle={editing ? toggle : undefined}
          />
        </div>
      ) : (
        <div
          ref={viewport}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          onPointerLeave={onPointerEnd}
          onClickCapture={onClickCapture}
          className="border-wiki-border bg-wiki-canvas rounded-wiki cursor-grab touch-pan-y overflow-clip border select-none active:cursor-grabbing"
        >
          {width > 0 && (
            <TimelineCanvas
              calendar={calendar}
              lanes={lanes}
              events={events}
              scale={scale}
              width={width}
              onSelect={select}
              onZoomCluster={zoomCluster}
            />
          )}
        </div>
      )}

      {grouped && (
        <section
          aria-label={text.cluster(grouped.length)}
          className="border-wiki-border bg-wiki-panel rounded-wiki fixed inset-x-2 bottom-16 z-20 flex max-h-64 flex-col gap-1 overflow-y-auto border p-2 shadow-2xl md:sticky md:inset-x-0 md:bottom-2"
        >
          {grouped.map((event) => (
            <button
              key={event.id}
              type="button"
              onClick={() => select(event.id)}
              className="hover:bg-wiki-hover rounded-wiki px-2 py-1 text-left text-sm"
            >
              {event.title} · {eventDateText(calendar, event)}
            </button>
          ))}
        </section>
      )}

      {open && (
        <EventDetail
          calendar={calendar}
          lanes={lanes}
          event={open}
          worldSlug={worldSlug}
          onClose={() => select(null)}
          journalEntries={journalEntries}
          onEdit={editing ? () => openForm(initialFrom(open, data.timeline.id)) : undefined}
        />
      )}
    </div>
  );
}
