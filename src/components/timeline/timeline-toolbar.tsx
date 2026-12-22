"use client";

import Link from "next/link";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { CalendarBlankIcon } from "@/components/icons/calendar-blank";
import { CalendarPlusIcon } from "@/components/icons/calendar-plus";
import { CaretUpIcon } from "@/components/icons/caret-up";
import { ClockCounterClockwiseIcon } from "@/components/icons/clock-counter-clockwise";
import { CrosshairIcon } from "@/components/icons/crosshair";
import { FlagIcon } from "@/components/icons/flag";
import { GearSixIcon } from "@/components/icons/gear-six";
import type { IconComponent } from "@/components/icons/icon";
import { PlusIcon } from "@/components/icons/plus";
import { ScrollIcon } from "@/components/icons/scroll";
import { SlidersHorizontalIcon } from "@/components/icons/sliders-horizontal";
import { es } from "@/i18n/es";
import {
  ModeButtons,
  toolBox,
  toolButton,
  ToolSeparator,
  type TimelineView,
} from "./timeline-view";

const text = es.timeline.screen;

export type AddKind = "event" | "predefined" | "start" | "today";
const ADD: { kind: AddKind; label: string; icon: IconComponent }[] = [
  { kind: "event", label: es.timeline.edit.newEvent, icon: CalendarPlusIcon },
  { kind: "predefined", label: es.quests.predefined.button, icon: ScrollIcon },
  { kind: "start", label: es.timeline.scope.markStart, icon: FlagIcon },
  { kind: "today", label: es.timeline.scope.moveToday, icon: ClockCounterClockwiseIcon },
];

type Popup = "jump" | "add" | "filters";

// La barra que flota abajo, al centro: ir a una fecha, añadir, filtros, ajustes y cómo se ve.
export function TimelineToolbar({
  view,
  worldSlug,
  jump,
  filters,
  add,
  settings,
}: {
  view: TimelineView;
  worldSlug: string;
  /** Lo que se abre con «Ir a fecha» y con «Filtros». */
  jump: ReactNode;
  filters: ReactNode;
  /** Solo quien edita: qué se puede añadir. */
  add?: { kinds: AddKind[]; onAdd: (kind: AddKind) => void } | undefined;
  settings?: { open: boolean; onToggle: () => void } | undefined;
}) {
  const [popup, setPopup] = useState<Popup | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!popup) return;
    const onDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setPopup(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setPopup(null);
      opener.current?.focus();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [popup]);

  const item = (kind: Popup, label: string, button: ReactNode, content: ReactNode, wide = "") => (
    // en un celular se abre a todo el ancho de la barra; con lugar, sobre su botón
    <div className="pane-md:relative">
      <button
        type="button"
        aria-label={label}
        title={label}
        aria-expanded={popup === kind}
        onClick={(event) => {
          opener.current = event.currentTarget;
          setPopup(popup === kind ? null : kind);
        }}
        className={wide || toolButton}
      >
        {button}
      </button>
      {popup === kind && (
        <div
          role="group"
          aria-label={label}
          className="wiki-float absolute inset-x-0 bottom-[calc(100%+8px)] max-h-[55dvh] overflow-y-auto p-1.5 pane-md:right-auto pane-md:w-64"
        >
          {content}
        </div>
      )}
    </div>
  );

  return (
    <div
      ref={root}
      role="toolbar"
      aria-label={text.tools}
      className={`${toolBox} absolute bottom-3.5 left-2 z-20 max-w-[calc(100%-1rem)] items-center md:left-1/2 md:-translate-x-1/2 md:gap-0.5`}
    >
      {item("jump", es.calendar.screen.goTo, <CrosshairIcon size={18} />, jump)}
      {add &&
        item(
          "add",
          text.add,
          <>
            <PlusIcon size={16} />
            {/* en un celular, abajo a la derecha está el botón de los dados: la barra no llega hasta ahí */}
            <span className="max-md:hidden">{text.add}</span>
            <CaretUpIcon size={13} className="max-md:hidden" />
          </>,
          ADD.filter((one) => add.kinds.includes(one.kind)).map(({ kind, label, icon: Icon }) => (
            <button
              key={kind}
              type="button"
              onClick={() => {
                setPopup(null);
                add.onAdd(kind);
              }}
              className="hover:bg-wiki-hover rounded-wiki flex min-h-11 w-full items-center gap-2.5 px-2.5 text-left text-sm md:min-h-9"
            >
              <Icon size={17} className="text-wiki-muted shrink-0" />
              {label}
            </button>
          )),
          "text-wiki-soft hover:bg-wiki-hover hover:text-wiki-text rounded-wiki flex h-11 min-w-11 items-center justify-center gap-1.5 text-[13px] font-bold md:h-9 md:px-2.5",
        )}
      {item("filters", text.filters, <SlidersHorizontalIcon size={18} />, filters)}
      {settings && (
        <button
          type="button"
          aria-label={es.timeline.edit.settings}
          title={es.timeline.edit.settings}
          aria-expanded={settings.open}
          onClick={settings.onToggle}
          className={toolButton}
        >
          <GearSixIcon size={18} />
        </button>
      )}
      <ToolSeparator />
      <ModeButtons view={view} />
      <span className="hidden pane-md:contents">
        <Link
          href={`/w/${worldSlug}/calendario`}
          aria-label={text.openCalendar}
          title={text.openCalendar}
          className={toolButton}
        >
          <CalendarBlankIcon size={18} />
        </Link>
      </span>
    </div>
  );
}
