"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { CalendarDotsIcon } from "@/components/icons/calendar-dots";
import { CaretDownIcon } from "@/components/icons/caret-down";
import { CastleTurretIcon } from "@/components/icons/castle-turret";
import { ChatTeardropTextIcon } from "@/components/icons/chat-teardrop-text";
import { ClockCounterClockwiseIcon } from "@/components/icons/clock-counter-clockwise";
import { DiceFiveIcon } from "@/components/icons/dice-five";
import type { IconComponent } from "@/components/icons/icon";
import { MusicNotesIcon } from "@/components/icons/music-notes";
import { PackageIcon } from "@/components/icons/package";
import { PawPrintIcon } from "@/components/icons/paw-print";
import { ScrollIcon } from "@/components/icons/scroll";
import { ShieldChevronIcon } from "@/components/icons/shield-chevron";
import { SpinnerBallIcon } from "@/components/icons/spinner-ball";
import { SquaresFourIcon } from "@/components/icons/squares-four";
import { SwordIcon } from "@/components/icons/sword";
import { TimelineMenuList } from "@/components/timeline/timeline-menu";
import { es } from "@/i18n/es";
import type { TimelineInfo } from "@/lib/timeline/types";

const ICONS = {
  calendar: CalendarDotsIcon,
  timelines: ClockCounterClockwiseIcon,
  combat: ShieldChevronIcon,
  boards: SquaresFourIcon,
  quests: ScrollIcon,
  catalog: PackageIcon,
  dungeons: CastleTurretIcon,
  bestiary: PawPrintIcon,
  simulator: SwordIcon,
  music: MusicNotesIcon,
  roulette: SpinnerBallIcon,
  requests: ChatTeardropTextIcon,
  dice: DiceFiveIcon,
} satisfies Record<string, IconComponent>;

export type WorldLink = { id: keyof typeof ICONS; href: string; title: string; note: string };

const box =
  "border-wiki-glass-line bg-wiki-glass hover:border-wiki-glass-line-strong hover:bg-wiki-hover flex h-full min-h-[62px] w-full items-center gap-3 rounded-[12px] border px-3 py-2.5";

/** Un acceso por herramienta, en Mundo y en Herramientas. El de las líneas de tiempo trae además el menú con cada una. */
export function WorldLinks({
  links,
  lines = null,
}: {
  links: WorldLink[];
  /** Solo si hay más de una línea para elegir. */
  lines?: { worldSlug: string; worldName: string; timelines: TimelineInfo[] } | null;
}) {
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(12.5rem,100%),1fr))] gap-2">
      {links.map((one) => {
        const Icon = ICONS[one.id];
        const content = (
          <>
            <span
              aria-hidden
              className="bg-wiki-selected text-wiki-soft grid size-[34px] shrink-0 place-items-center rounded-[10px]"
            >
              <Icon size={17} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13.5px] leading-snug font-bold">{one.title}</span>
              {one.note && (
                <span className="text-wiki-muted block text-[12.5px] leading-snug">{one.note}</span>
              )}
            </span>
          </>
        );
        return (
          <li key={one.id} className="relative">
            <Link
              href={one.href}
              className={`${box} ${one.id === "timelines" && lines ? "pr-12" : ""}`}
            >
              {content}
            </Link>
            {one.id === "timelines" && lines && <LinesMenu {...lines} />}
          </li>
        );
      })}
    </ul>
  );
}

function LinesMenu(props: { worldSlug: string; worldName: string; timelines: TimelineInfo[] }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();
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
    <div ref={root}>
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={id}
        aria-label={es.worldHome.chooseLine}
        title={es.worldHome.chooseLine}
        onClick={() => setOpen(!open)}
        className="text-wiki-muted hover:text-wiki-text rounded-wiki absolute inset-y-0 right-0 grid w-11 place-items-center"
      >
        <CaretDownIcon size={16} />
      </button>
      {open && (
        <nav
          id={id}
          aria-label={es.timeline.lines.menu}
          className="wiki-float absolute top-[calc(100%+6px)] left-0 z-30 max-h-[min(24rem,60dvh)] w-full min-w-60 overflow-y-auto p-1.5 backdrop-blur-md"
        >
          <TimelineMenuList {...props} currentId="" onPick={() => setOpen(false)} />
        </nav>
      )}
    </div>
  );
}
