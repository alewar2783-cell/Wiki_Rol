"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CaretDownIcon } from "@/components/icons/caret-down";
import { ClockCounterClockwiseIcon } from "@/components/icons/clock-counter-clockwise";
import { CompassIcon } from "@/components/icons/compass";
import { RowsIcon } from "@/components/icons/rows";
import { es } from "@/i18n/es";
import { isGlobalLine, orderTimelines } from "@/lib/timeline/overview";
import type { TimelineInfo } from "@/lib/timeline/types";

const text = es.timeline.lines;
const option =
  "hover:bg-wiki-hover rounded-wiki aria-[current=page]:bg-wiki-selected flex min-h-11 items-center gap-2 px-2.5 py-1 text-sm md:min-h-8";

/** Todas las líneas que ve quien mira, la Global arriba, y al final la vista en paralelo. */
export function TimelineMenuList({
  worldSlug,
  worldName,
  timelines,
  currentId,
  onPick,
}: {
  worldSlug: string;
  worldName: string;
  timelines: TimelineInfo[];
  /** Nulo: se está viendo todas en paralelo. */
  currentId: string | null;
  onPick?: (() => void) | undefined;
}) {
  return (
    <ul className="flex flex-col gap-0.5">
      {orderTimelines(timelines, worldName).map((one) => {
        const Icon = isGlobalLine(one.name, worldName) ? CompassIcon : ClockCounterClockwiseIcon;
        return (
          <li key={one.id}>
            <Link
              href={`/w/${worldSlug}/linea?linea=${one.id}`}
              aria-current={one.id === currentId ? "page" : undefined}
              onClick={onPick}
              className={option}
            >
              <Icon size={16} />
              <span className="min-w-0 break-words">{one.name}</span>
            </Link>
          </li>
        );
      })}
      <li className="border-wiki-glass-line mt-1 border-t pt-1">
        <Link
          href={`/w/${worldSlug}/linea?vista=todas`}
          aria-current={currentId === null ? "page" : undefined}
          onClick={onPick}
          className={option}
        >
          <RowsIcon size={16} />
          {text.seeAll}
        </Link>
      </li>
    </ul>
  );
}

// El nombre de la línea como pastilla: al tocarlo se abre el menú de líneas.
export function TimelineMenu({
  description = "",
  ...props
}: Omit<Parameters<typeof TimelineMenuList>[0], "onPick"> & {
  /** Lo que el GM escribió sobre la línea abierta. */
  description?: string;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const current = props.timelines.find((one) => one.id === props.currentId);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={root} className="relative max-w-full min-w-0 shrink-0">
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="border-wiki-glass-line bg-wiki-glass-strong text-wiki-text flex min-h-11 max-w-full min-w-0 items-center gap-2 rounded-[10px] border px-3 text-sm font-bold md:min-h-[34px]"
      >
        <span className="sr-only">{es.timeline.screen.picker}</span>
        <span className="truncate">{current?.name ?? text.parallel}</span>
        <CaretDownIcon size={14} />
      </button>
      {open && (
        <nav
          aria-label={text.menu}
          className="wiki-float absolute top-[calc(100%+6px)] left-0 z-50 max-h-[min(24rem,60dvh)] w-72 max-w-[calc(100vw-2rem)] overflow-y-auto p-1.5 backdrop-blur-md"
        >
          {description && (
            <p className="text-wiki-muted border-wiki-glass-line mb-1 border-b px-2.5 pt-1 pb-2 text-xs break-words">
              {description}
            </p>
          )}
          <TimelineMenuList {...props} onPick={() => setOpen(false)} />
        </nav>
      )}
    </div>
  );
}
