"use client";

import { PlusIcon } from "@/components/icons/plus";
import { useState, useTransition } from "react";
import { es } from "@/i18n/es";
import type { EffectTarget } from "@/lib/sheets/effects";
import type { EffectRecipe } from "@/lib/sheets/effects-recipe";
import type { EffectOutcome } from "@/server/actions/effects";
import { EffectLinesEditor } from "./effect-lines-editor";
import type { EditableLine, EffectLineInput } from "./effect-lines-model";
import { type NewTempEffect, validateTempEffect } from "./temp-effects-model";

const box =
  "border-wiki-border bg-wiki-bg rounded-wiki min-w-0 border px-1.5 py-0.5 text-sm disabled:opacity-60";

/** El formulario de un efecto temporal nuevo: nombre, duración y sus renglones. */
export function TempEffectForm({
  targets,
  recipe,
  isGm,
  onAdd,
}: {
  targets: readonly EffectTarget[];
  recipe: EffectRecipe;
  isGm: boolean;
  onAdd: (input: NewTempEffect & { lines: EffectLineInput[] }) => Promise<EffectOutcome>;
}) {
  const t = es.effects.active;
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [durationKind, setDurationKind] = useState<"rounds" | "rest">("rounds");
  const [roundsText, setRoundsText] = useState("3");
  const [lines, setLines] = useState<EditableLine[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-wiki-link flex items-center gap-1 self-start text-sm hover:underline"
      >
        <PlusIcon size={14} aria-hidden /> {t.add}
      </button>
    );
  }

  const reset = () => {
    setOpen(false);
    setName("");
    setDurationKind("rounds");
    setRoundsText("3");
    setLines([]);
    setError(null);
  };

  // No es un <form>: el editor de renglones de adentro tiene el suyo, y un formulario no va dentro de otro
  const submit = () => {
    const checked = validateTempEffect({ name, durationKind, roundsText });
    if (!checked.ok) {
      setError(checked.error);
      return;
    }
    setError(null);
    startTransition(async () => {
      const outcome = await onAdd({
        ...checked.value,
        lines: lines.map(({ target, step, value, hidden }) => ({
          target,
          step,
          value,
          ...(isGm ? { hidden } : {}),
        })),
      });
      if (outcome.ok) reset();
      else setError(outcome.error);
    });
  };

  return (
    <div
      role="group"
      aria-label={t.add}
      className="border-wiki-border rounded-wiki flex flex-col gap-1.5 border p-2"
    >
      <label className="flex flex-col gap-0.5 text-sm">
        {t.form.name}
        <input
          autoFocus
          value={name}
          maxLength={80}
          list="temp-effect-examples"
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              submit();
            }
          }}
          className={box}
        />
        {/* Ejemplos hasta que el GM defina la lista oficial de su mundo */}
        <datalist id="temp-effect-examples">
          {t.examples.map((example) => (
            <option key={example} value={example} />
          ))}
        </datalist>
      </label>
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-0.5 text-sm">
          {t.form.duration}
          <select
            value={durationKind}
            onChange={(event) => setDurationKind(event.target.value as "rounds" | "rest")}
            className={box}
          >
            <option value="rounds">{t.form.kinds.rounds}</option>
            <option value="rest">{t.form.kinds.rest}</option>
          </select>
        </label>
        {durationKind === "rounds" && (
          <label className="flex flex-col gap-0.5 text-sm">
            {t.form.rounds}
            <input
              inputMode="numeric"
              value={roundsText}
              onChange={(event) => setRoundsText(event.target.value)}
              className={`${box} w-20 text-right tabular-nums`}
            />
          </label>
        )}
      </div>
      <div className="flex flex-col gap-0.5">
        <span className="text-sm">{t.lines}</span>
        <EffectLinesEditor
          lines={lines}
          targets={targets}
          recipe={recipe}
          canHide={isGm}
          readOnly={false}
          onSave={(next): Promise<EffectOutcome> => {
            setLines(
              next.map((line, index) => ({
                ...line,
                id: String(index),
                hidden: line.hidden === true,
              })),
            );
            return Promise.resolve({ ok: true });
          }}
        />
      </div>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={submit}
          disabled={busy}
          className="text-wiki-link text-sm hover:underline disabled:opacity-50"
        >
          {t.form.create}
        </button>
        <button type="button" onClick={reset} className="text-wiki-muted text-sm hover:underline">
          {t.form.cancel}
        </button>
      </div>
      {error && (
        <p role="alert" className="text-wiki-danger text-xs">
          {error}
        </p>
      )}
    </div>
  );
}
