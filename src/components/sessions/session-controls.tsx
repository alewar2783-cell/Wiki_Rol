"use client";

import type { IconComponent } from "@/components/icons/icon";
import { PlayIcon } from "@/components/icons/play";
import { StopFillIcon } from "@/components/icons/stop-fill";
import { type FormEvent, useState, useTransition } from "react";
import { es } from "@/i18n/es";
import { endSession, startSession } from "@/server/actions/sessions";

// Botones del GM para iniciar y terminar la sesión de juego de una partida (F5.4, SES-01).
// Se usan en la portada del mundo (cada partida) y en el panel de dados (la partida en curso).

export function SessionControls({
  worldSlug,
  playthroughId,
  active,
  compact = false,
  onChange,
}: {
  worldSlug: string;
  playthroughId: string;
  /** Hay una sesión en curso en esta partida. */
  active: boolean;
  /** En una sola fila, sin ayuda (el panel de dados). */
  compact?: boolean;
  /** Después de iniciar o terminar (el panel de dados vuelve a pedir su registro). */
  onChange?: () => void;
}) {
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, startBusy] = useTransition();

  const run = (action: typeof startSession) =>
    startBusy(async () => {
      setError(null);
      const outcome = await action({ worldSlug, playthroughId, title: title || undefined });
      if (!outcome.ok) {
        setError(outcome.error);
        return;
      }
      setTitle("");
      onChange?.();
    });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    run(startSession);
  };

  return (
    <div className="flex flex-col gap-1">
      {active ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => run(endSession)}
          className={
            compact
              ? "btn btn-sm hover:border-wiki-danger"
              : "border-wiki-border hover:border-wiki-danger rounded-wiki flex items-center gap-1 self-start border px-2 py-1 text-xs disabled:opacity-50"
          }
        >
          <StopFillIcon size={12} aria-hidden /> {busy ? es.sessions.ending : es.sessions.end}
        </button>
      ) : compact ? (
        <form onSubmit={submit} className="flex items-center gap-1.5">
          <input
            aria-label={es.sessions.titleLabel}
            title={es.sessions.titleHint}
            value={title}
            maxLength={120}
            onChange={(event) => setTitle(event.target.value)}
            placeholder={es.sessions.titleLabel}
            className="border-wiki-glass-line h-[1.875rem] min-w-0 flex-1 rounded-[var(--wiki-radius)] border bg-[color-mix(in_srgb,var(--wiki-bg)_45%,transparent)] px-2 text-xs max-md:h-11"
          />
          <button type="submit" disabled={busy} className="btn btn-sm">
            <PlayIcon size={12} aria-hidden /> {busy ? es.sessions.starting : es.sessions.start}
          </button>
        </form>
      ) : (
        <form onSubmit={submit} className="flex flex-wrap items-end gap-1">
          <label className="flex min-w-0 flex-1 flex-col gap-0.5 text-[11px]">
            {es.sessions.titleLabel}
            <input
              value={title}
              maxLength={120}
              onChange={(event) => setTitle(event.target.value)}
              placeholder={es.sessions.titlePlaceholder}
              className="border-wiki-border bg-wiki-bg rounded-wiki border px-2 py-1 text-xs"
            />
          </label>
          <button
            type="submit"
            disabled={busy}
            className="bg-wiki-accent text-wiki-bg rounded-wiki flex items-center gap-1 px-2 py-1 text-xs font-bold disabled:opacity-50"
          >
            <PlayIcon size={12} aria-hidden /> {busy ? es.sessions.starting : es.sessions.start}
          </button>
          <p className="text-wiki-muted w-full text-[11px]">{es.sessions.titleHint}</p>
        </form>
      )}
      {error && (
        <p role="alert" className="text-wiki-danger text-xs">
          {error}
        </p>
      )}
    </div>
  );
}

/** Un botón que pide confirmación antes de borrar ("¿Seguro?"). */
export function ConfirmButton({
  label,
  icon: Icon,
  onConfirm,
  disabled,
}: {
  label: string;
  /** Con ícono, el texto queda como nombre accesible. */
  icon?: IconComponent;
  onConfirm: () => void;
  disabled?: boolean;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking && Icon) {
    return (
      <button
        type="button"
        aria-label={label}
        title={label}
        disabled={disabled}
        onClick={() => setAsking(true)}
        className="text-wiki-muted hover:text-wiki-danger hover:bg-wiki-hover grid size-7 shrink-0 place-items-center rounded-[var(--wiki-radius)] disabled:opacity-50 max-md:size-11"
      >
        <Icon size={15} />
      </button>
    );
  }
  if (!asking) {
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={() => setAsking(true)}
        className="text-wiki-danger min-h-7 self-start text-[11px] font-normal tracking-normal normal-case hover:underline disabled:opacity-50 max-md:min-h-11"
      >
        {label}
      </button>
    );
  }
  return (
    <span
      role="group"
      aria-label={label}
      className="flex flex-wrap items-center gap-2 text-[11px] font-normal tracking-normal normal-case max-md:[&>button]:min-h-11"
    >
      <span className="text-wiki-muted">{es.sessions.confirm}</span>
      <button
        type="button"
        onClick={() => {
          setAsking(false);
          onConfirm();
        }}
        className="text-wiki-danger font-bold hover:underline"
      >
        {es.sessions.confirmYes}
      </button>
      <button type="button" onClick={() => setAsking(false)} className="hover:underline">
        {es.sessions.cancel}
      </button>
    </span>
  );
}
