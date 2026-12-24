"use client";

import {
  type CSSProperties,
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { PieceIcon, toneStyle } from "@/components/bestiary/piece-icon";
import { MinusIcon } from "@/components/icons/minus";
import { PlusIcon } from "@/components/icons/plus";
import type { IconComponent } from "@/components/icons/icon";
import { IconButton } from "@/components/shell/ui";
import { esBestiary } from "@/i18n/bestiary";
import { esLiveCombat } from "@/i18n/live-combat";

// Las piezas chicas del combate en vivo. En celular todo lo que se toca mide 44 px.

export const digits = (text: string) => text.replace(/\D/g, "").slice(0, 4);
/** El número escrito, o null si no hay ninguno. */
export const whole = (text: string) => (digits(text) ? Number(digits(text)) : null);
export const list = (parts: string[]) =>
  new Intl.ListFormat("es", { type: "conjunction" }).format(parts);

const AVATAR = {
  sm: "size-7 rounded-lg text-sm",
  md: "size-9 rounded-[10px]",
  lg: "size-12 rounded-2xl text-xl",
};
const AVATAR_ICON = { sm: 16, md: 20, lg: 28 };
/** Un personaje se reconoce por su inicial; una criatura, por su dibujo. */
export function Avatar({
  of: c,
  size = "md",
  className = "",
}: {
  of: { name: string; icon: string | null; tone: number; pj?: unknown };
  size?: keyof typeof AVATAR;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      style={toneStyle(c.tone)}
      className={`grid shrink-0 place-items-center bg-[color-mix(in_srgb,var(--tone)_20%,var(--wiki-canvas))] font-bold text-(--tone) ${AVATAR[size]} ${className}`}
    >
      {c.pj ? (
        c.name.charAt(0).toUpperCase()
      ) : (
        <PieceIcon name={c.icon} kind="species" size={AVATAR_ICON[size]} />
      )}
    </span>
  );
}

export function Bar({ now, max, mana = false }: { now: number; max: number; mana?: boolean }) {
  const part = max > 0 ? Math.min(1, now / max) : 0;
  const low = !mana && part <= 0.25;
  return (
    <span
      aria-hidden
      className={`block h-2 min-w-0 flex-1 overflow-hidden rounded-full border bg-[color-mix(in_srgb,var(--wiki-bg)_55%,transparent)] ${low ? "border-wiki-danger" : "border-wiki-glass-line"}`}
    >
      <span
        className={`block h-full rounded-full ${mana ? "bg-wiki-mp" : "bg-wiki-hp"}`}
        style={{ width: `${Math.round(part * 100)}%` }}
      />
    </span>
  );
}

export const SectionTitle = ({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) => <h3 className={`text-wiki-muted text-[13px] font-bold ${className}`}>{children}</h3>;

const NOTE = {
  plain: "border-wiki-glass-line-strong",
  gm: "border-wiki-gm-line bg-wiki-gm-tint border-dashed",
  ok: "border-[color-mix(in_srgb,var(--wiki-success)_45%,transparent)]",
  focus: "border-(--wiki-focus)",
};
export function Note({
  icon: Icon,
  tone = "plain",
  live = false,
  children,
}: {
  icon: IconComponent;
  tone?: keyof typeof NOTE;
  live?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      role={live ? "status" : undefined}
      className={`bg-wiki-control flex flex-wrap items-center gap-x-2.5 gap-y-1.5 rounded-xl border px-3 py-2 text-sm ${NOTE[tone]}`}
    >
      <Icon size={18} className="text-wiki-muted shrink-0" />
      {children}
    </div>
  );
}

/** Más y menos, sin tope de abajo: bajar del último quita lo que se está contando. */
export function Count({
  value,
  label,
  onStep,
  max = 20,
}: {
  value: number;
  label: string;
  onStep: (step: 1 | -1) => void;
  max?: number;
}) {
  const t = esBestiary.result;
  return (
    <div
      role="group"
      aria-label={label}
      className="border-wiki-glass-line-strong rounded-wiki inline-flex shrink-0 items-center border"
    >
      <IconButton icon={MinusIcon} label={t.less} iconSize={14} onClick={() => onStep(-1)} />
      <b aria-live="polite" className="min-w-6 text-center tabular-nums">
        {value}
      </b>
      <IconButton
        icon={PlusIcon}
        label={t.moreOne}
        iconSize={14}
        disabled={value >= max}
        onClick={() => onStep(1)}
      />
    </div>
  );
}

/** Un número que se guarda al salir o con Enter. */
export function NumberBox({
  value,
  label,
  onCommit,
  className = "",
}: {
  value: number;
  label: string;
  onCommit: (value: number) => void;
  className?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const save = () => {
    const next = draft === null ? null : whole(draft);
    setDraft(null);
    if (next !== null && next !== value) onCommit(next);
  };
  return (
    <input
      inputMode="numeric"
      autoComplete="off"
      aria-label={label}
      value={draft ?? String(value)}
      onFocus={(event) => event.target.select()}
      onChange={(event) => setDraft(digits(event.target.value))}
      onBlur={save}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
      }}
      className={className}
    />
  );
}

/** Un dado con su rótulo y la notación: «Velocidad 1d10». */
export function DiceBox({
  label,
  notation,
  value,
  onCommit,
  children,
}: {
  label: string;
  notation: string;
  value?: number;
  onCommit?: (value: number) => void;
  children?: ReactNode;
}) {
  return (
    <div className="max-w-36 min-w-0 flex-1">
      <span className="text-wiki-soft mb-1 flex justify-between gap-1 text-xs font-semibold">
        {label}
        <small className="text-wiki-muted truncate font-normal">
          {notation || esLiveCombat.noDice}
        </small>
      </span>
      {children ??
        (value !== undefined && onCommit && (
          <NumberBox value={value} label={label} onCommit={onCommit} className={diceInput} />
        ))}
    </div>
  );
}
export const diceInput =
  "border-wiki-glass-line-strong text-wiki-text rounded-wiki h-11 w-full min-w-0 border bg-[color-mix(in_srgb,var(--wiki-bg)_45%,transparent)] px-2 text-center text-lg font-bold tabular-nums";

// ── Menús ────────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Un menú que flota sobre todo, al lado de lo que lo abrió. Va fuera de la lista porque la lista se desliza y lo
 * cortaría. Se cierra con Escape y al tocar afuera, y el foco vuelve al botón.
 */
export function Popover({
  anchor,
  label,
  onClose,
  children,
}: {
  anchor: HTMLElement;
  label: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<CSSProperties>({ visibility: "hidden", top: 0, left: 0 });
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  useLayoutEffect(() => {
    const node = box.current;
    if (!node) return;
    const settle = () => {
      // La fila puede haberse redibujado: sin ancla se queda donde estaba
      if (!anchor.isConnected) return;
      const from = anchor.getBoundingClientRect();
      const { offsetWidth: width, offsetHeight: height } = node;
      const below = from.bottom + 4;
      const top =
        below + height > window.innerHeight - 8
          ? Math.max(8, Math.min(from.top - height - 4, window.innerHeight - height - 8))
          : below;
      const left = Math.max(8, Math.min(from.right - width, window.innerWidth - width - 8));
      setPlace({ top, left });
    };
    settle();
    const watch = new ResizeObserver(settle);
    watch.observe(node);
    window.addEventListener("resize", settle);
    return () => {
      watch.disconnect();
      window.removeEventListener("resize", settle);
    };
  }, [anchor]);

  useEffect(() => {
    if (window.matchMedia("(pointer: fine)").matches)
      box.current?.querySelector<HTMLElement>("button, input, select")?.focus({
        preventScroll: true,
      });
    const onDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!box.current?.contains(target) && !anchor.contains(target)) close.current();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        close.current();
        if (anchor.isConnected) anchor.focus({ preventScroll: true });
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [anchor]);

  return createPortal(
    <div
      ref={box}
      role="group"
      aria-label={label}
      data-combat-menu
      style={place}
      className="wiki-float touch-form bg-wiki-canvas text-wiki-text fixed z-[55] max-h-[calc(100dvh-1rem)] w-[min(20.5rem,calc(100vw-1rem))] overflow-y-auto p-1.5 text-[15px]"
    >
      {children}
    </div>,
    document.body,
  );
}

export function MenuRow({
  icon: Icon,
  children,
  end,
  onClick,
  pressed,
  danger = false,
}: {
  icon?: IconComponent;
  children: ReactNode;
  end?: ReactNode;
  onClick: () => void;
  pressed?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`hover:bg-wiki-hover flex min-h-11 w-full items-center gap-2.5 rounded px-2.5 text-left md:min-h-9 ${danger ? "text-wiki-danger" : ""}`}
    >
      {Icon && <Icon size={18} className={`shrink-0 ${danger ? "" : "text-wiki-muted"}`} />}
      <span className="min-w-0 flex-1">{children}</span>
      {end && <span className="text-wiki-muted shrink-0 text-[13px]">{end}</span>}
    </button>
  );
}

/** Lo último que se le pasó, para usarlo desde un aviso o un reloj sin volver a suscribirse. */
export function useLatest<T>(value: T): RefObject<T> {
  const ref = useRef(value);
  useEffect(() => {
    ref.current = value;
  });
  return ref;
}
