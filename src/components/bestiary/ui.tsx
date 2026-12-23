"use client";

import { type ReactNode, useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { MinusIcon } from "@/components/icons/minus";
import { PlusIcon } from "@/components/icons/plus";
import { XIcon } from "@/components/icons/x";
import { IconButton } from "@/components/shell/ui";
import { esBestiary } from "@/i18n/bestiary";
import type { Difficulty } from "@/lib/bestiary/difficulty";
import { MAX_COUNT } from "@/lib/bestiary/types";

// Las piezas chicas del bestiario. En celular todo lo que se toca mide 44 px.

const t = esBestiary;

export const inputClass =
  "border-wiki-glass-line-strong text-wiki-text placeholder:text-wiki-muted rounded-wiki h-11 w-full min-w-0 border bg-[color-mix(in_srgb,var(--wiki-bg)_45%,transparent)] px-3 text-base md:h-9 md:text-[15px]";
export const areaClass = `${inputClass} h-auto min-h-20 py-2 md:h-auto`;
export const selectClass =
  "border-wiki-glass-line-strong bg-wiki-panel text-wiki-text rounded-wiki h-11 w-full min-w-0 border px-2 text-base md:h-9 md:text-[15px]";
/** Las opciones para tocar (modificadores, equipo, filtros). */
export const chipClass =
  "border-wiki-glass-line-strong bg-wiki-control text-wiki-soft hover:border-(--wiki-focus) hover:text-wiki-text aria-pressed:border-wiki-accent aria-pressed:bg-wiki-accent-tint aria-pressed:text-wiki-accent inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm font-semibold whitespace-nowrap md:min-h-[34px]";
export const quietChipClass =
  "text-wiki-link hover:bg-wiki-hover inline-flex min-h-11 items-center rounded-full px-3 text-sm font-semibold md:min-h-[34px]";

export function Chip({
  children,
  pressed,
  onClick,
  title,
  label,
}: {
  children: ReactNode;
  pressed?: boolean;
  onClick: () => void;
  title?: string | undefined;
  label?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      aria-label={label}
      title={title || undefined}
      onClick={onClick}
      className={chipClass}
    >
      {children}
    </button>
  );
}

export function PlusChip({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="border-wiki-glass-line-strong text-wiki-muted hover:text-wiki-text grid size-11 shrink-0 place-items-center rounded-full border border-dashed hover:border-(--wiki-focus) md:size-[34px]"
    >
      <PlusIcon size={16} />
    </button>
  );
}

const DIFFICULTY_TONE: Record<Difficulty, string> = {
  easy: "text-wiki-success",
  even: "text-wiki-text",
  hard: "text-wiki-warning",
  deadly: "text-wiki-danger",
};
export function DifficultyTag({
  level,
  title,
  className = "",
}: {
  level: Difficulty;
  title?: string;
  className?: string;
}) {
  return (
    <span
      title={title}
      className={`border-wiki-glass-line bg-wiki-canvas inline-flex h-6 shrink-0 items-center rounded-full border px-2.5 text-xs font-bold ${DIFFICULTY_TONE[level]} ${className}`}
    >
      {t.difficulty[level]}
    </span>
  );
}

export function Stepper({
  value,
  onChange,
  label,
}: {
  value: number;
  onChange: (value: number) => void;
  label: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="border-wiki-glass-line-strong rounded-wiki inline-flex shrink-0 items-center border"
    >
      <IconButton
        icon={MinusIcon}
        label={t.result.less}
        iconSize={14}
        disabled={value <= 1}
        onClick={() => onChange(value - 1)}
      />
      <b aria-live="polite" className="min-w-6 text-center tabular-nums">
        {value}
      </b>
      <IconButton
        icon={PlusIcon}
        label={t.result.moreOne}
        iconSize={14}
        disabled={value >= MAX_COUNT}
        onClick={() => onChange(value + 1)}
      />
    </div>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly (readonly [T, string])[];
  value: T | null;
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="border-wiki-glass-line rounded-wiki flex gap-0.5 border bg-[color-mix(in_srgb,var(--wiki-bg)_45%,transparent)] p-[3px]"
    >
      {options.map(([key, text]) => (
        <button
          key={key}
          type="button"
          aria-pressed={value === key}
          onClick={() => onChange(key)}
          className="text-wiki-muted hover:text-wiki-text aria-pressed:bg-wiki-selected aria-pressed:text-wiki-text min-h-11 flex-1 rounded-[calc(var(--wiki-radius)-2px)] px-2 text-sm font-semibold md:min-h-8"
        >
          {text}
        </button>
      ))}
    </div>
  );
}

/** Rótulo + control. Con `group`, para varios controles juntos. */
export function Field({
  label,
  hint,
  group = false,
  children,
}: {
  label: string;
  hint?: string | undefined;
  group?: boolean;
  children: ReactNode;
}) {
  const id = useId();
  const body = (
    <>
      <span id={id} className="text-wiki-soft text-[13px] font-semibold">
        {label}
      </span>
      {children}
      {hint && <span className="text-wiki-muted text-[13px] leading-snug">{hint}</span>}
    </>
  );
  return group ? (
    <div role="group" aria-labelledby={id} className="flex flex-col gap-1.5">
      {body}
    </div>
  ) : (
    <label className="flex min-w-0 flex-col gap-1.5">{body}</label>
  );
}

/**
 * Una ventana encima de todo (`<dialog>` del navegador: atrapa el foco y se cierra con Escape). Al cerrarse, el foco
 * vuelve a `returnTo`, lo que la abrió.
 */
export function Modal({
  title,
  onClose,
  returnTo,
  footer,
  children,
  onSubmit,
}: {
  title: string;
  onClose: () => void;
  returnTo?: HTMLElement | null;
  footer: ReactNode;
  children: ReactNode;
  onSubmit?: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (!node.open) node.showModal();
    node.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    return () => {
      node.close();
      if (returnTo?.isConnected) returnTo.focus({ preventScroll: true });
    };
  }, [returnTo]);

  return createPortal(
    <dialog
      ref={dialog}
      aria-labelledby={id}
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return; // el «Cancelar» de elegir un archivo también se llama así
        event.preventDefault();
        onClose();
      }}
      className="wiki-float text-wiki-text bg-wiki-canvas m-auto max-h-none w-[min(29rem,calc(100vw-1rem))] max-w-none p-0 backdrop:bg-black/60"
    >
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit?.();
        }}
        className="flex max-h-[calc(100dvh-1.5rem)] flex-col"
      >
        <div className="border-wiki-line flex shrink-0 items-center gap-2 border-b py-1.5 pr-1.5 pl-4">
          <h2 id={id} className="min-w-0 flex-1 truncate font-bold">
            {title}
          </h2>
          <IconButton icon={XIcon} label={t.close} onClick={onClose} />
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">{children}</div>
        <div className="border-wiki-line flex shrink-0 flex-wrap items-center justify-end gap-2 border-t p-3">
          {footer}
        </div>
      </form>
    </dialog>,
    document.body,
  );
}

/** El botón que abrió algo desde un menú ya no está cuando la ventana se cierra: el foco vuelve al del menú. */
export function focusTarget(): HTMLElement | null {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement) || active === document.body) return null;
  const menu = active.closest(".wiki-float[role='group']");
  const button = menu?.previousElementSibling;
  return button instanceof HTMLElement ? button : active;
}
