"use client";

import { XIcon } from "@/components/icons/x";
import { useEffect } from "react";
import { es } from "@/i18n/es";
import { type Breakdown, effectNumberText } from "@/lib/sheets/effects";

/**
 * Cómo se llegó a un número: la base, cada paso de la receta con lo que sumó y de dónde viene, y el
 * resultado. Un origen que el GM ocultó se llama «Efecto oculto» (la base de datos ya no manda el nombre).
 * En el celular es una hoja que sube desde abajo.
 */
export function BreakdownDialog({
  breakdown,
  onClose,
}: {
  breakdown: Breakdown;
  onClose: () => void;
}) {
  const t = es.effects.breakdown;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const origin = (name: string | null) => name ?? t.hiddenSource;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.title(breakdown.label)}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 md:items-center md:px-2"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="border-wiki-border bg-wiki-canvas rounded-t-wiki md:rounded-wiki flex max-h-[85vh] w-full max-w-md flex-col gap-3 overflow-y-auto border p-3 shadow-2xl">
        <header className="flex items-center justify-between gap-2">
          <h2 className="font-display text-wiki-accent text-lg font-bold">
            {t.title(breakdown.label)}
          </h2>
          <button
            type="button"
            aria-label={t.close}
            onClick={onClose}
            className="text-wiki-muted hover:text-wiki-text hover:bg-wiki-hover rounded-wiki p-1"
          >
            <XIcon size={18} aria-hidden />
          </button>
        </header>
        <dl className="flex flex-col gap-1.5 text-sm">
          <div className="flex items-baseline justify-between gap-2">
            <dt>{t.base}</dt>
            <dd className="tabular-nums">{effectNumberText(breakdown.base)}</dd>
          </div>
          {breakdown.steps.map((step) => (
            <div key={step.key} className="border-wiki-border flex flex-col border-t pt-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <dt>{step.label}</dt>
                <dd className="tabular-nums">
                  <span className="text-wiki-muted">{effectNumberText(step.before)} → </span>
                  <span>{effectNumberText(step.after)}</span>
                </dd>
              </div>
              <p className="text-wiki-muted text-xs">
                {step.sources.map(origin).join(", ")} · x = {effectNumberText(step.x)}
              </p>
              {step.error && (
                <p role="alert" className="text-wiki-danger text-xs">
                  {t.stepError}: {step.error}
                </p>
              )}
            </div>
          ))}
          <div className="border-wiki-border flex items-baseline justify-between gap-2 border-t pt-1.5 font-semibold">
            <dt>{t.result}</dt>
            <dd className="tabular-nums">{effectNumberText(breakdown.result)}</dd>
          </div>
        </dl>
        {breakdown.ignored.length > 0 && (
          <section className="flex flex-col gap-1">
            <h3 className="text-wiki-muted text-xs font-semibold tracking-wide uppercase">
              {t.ignoredTitle}
            </h3>
            <ul className="text-wiki-muted text-xs">
              {breakdown.ignored.map(({ line, reason }, index) => (
                <li key={line.id ?? `${line.target}-${line.step}-${index}`}>
                  {origin(line.sourceName)}: {line.target} · {line.step} ·{" "}
                  {reason === "no-target" ? t.noTarget : t.noStep}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
