"use client";

import { ArrowDownIcon } from "@/components/icons/arrow-down";
import { ArrowUpIcon } from "@/components/icons/arrow-up";
import { PlusIcon } from "@/components/icons/plus";
import { TrashIcon } from "@/components/icons/trash";
import { useState, useTransition } from "react";
import { es } from "@/i18n/es";
import {
  type EffectJoin,
  type EffectRecipe,
  effectJoins,
  MAX_EFFECT_STEPS,
} from "@/lib/sheets/effects-recipe";
import { parseNumberInput } from "@/lib/sheets/variables";
import type { EffectOutcome } from "@/server/actions/effects";
import {
  addStep,
  moveStep,
  probeText,
  removeStep,
  restoreFactory,
  saveRecipe,
  updateStep,
} from "./recipe-model";

const box =
  "border-wiki-border bg-wiki-bg rounded-wiki min-w-0 border px-1.5 py-0.5 text-sm disabled:opacity-60";
const iconButton =
  "text-wiki-muted hover:text-wiki-text hover:bg-wiki-hover rounded-wiki p-1 disabled:opacity-30";

/** Los valores de ejemplo del probador (los mismos para todos los pasos). */
type Probe = { base: string; v: string; x: string };
const DEFAULT_PROBE: Probe = { base: "12", v: "12", x: "25" };

/**
 * La receta de efectos: los pasos, en orden, con lo que hace cada uno. La del mundo la edita el GM;
 * cada ficha puede tener la suya. Una fórmula que no se puede leer no se guarda, y el probador deja
 * ver el resultado de cada paso con números de ejemplo.
 */
export function RecipeEditor({
  recipe,
  scope,
  onSave,
  onReset,
}: {
  recipe: EffectRecipe;
  scope: "world" | "sheet";
  onSave: (recipe: EffectRecipe) => Promise<EffectOutcome>;
  /** Solo en una ficha con receta propia: la devuelve a la del mundo. */
  onReset?: () => Promise<EffectOutcome>;
}) {
  const t = es.effects.recipe;
  // Lo que ya llegó del servidor reemplaza el borrador; mientras se edita, manda el borrador
  const [seen, setSeen] = useState(recipe);
  const [draft, setDraft] = useState(recipe);
  if (seen !== recipe) {
    setSeen(recipe);
    setDraft(recipe);
  }
  const [probe, setProbe] = useState(DEFAULT_PROBE);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, startTransition] = useTransition();

  const change = (next: EffectRecipe) => {
    setSaved(false);
    setError(null);
    setDraft(next);
  };
  const numberOf = (text: string) => {
    const parsed = parseNumberInput(text);
    return parsed.ok && parsed.value !== null ? parsed.value : 0;
  };
  const sample = { base: numberOf(probe.base), v: numberOf(probe.v), x: numberOf(probe.x) };

  const run = (task: () => Promise<EffectOutcome>) =>
    startTransition(async () => {
      const outcome = await task();
      if (outcome.ok) setSaved(true);
      else setError(outcome.error);
    });

  return (
    <div className="flex flex-col gap-3">
      <p className="text-wiki-muted text-xs">{scope === "world" ? t.worldHint : t.sheetHint}</p>
      <p className="text-wiki-muted text-xs">{t.stepsHint}</p>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-wiki-muted">{t.probe}</span>
        {(["base", "v", "x"] as const).map((name) => (
          <label key={name} className="flex items-center gap-1">
            <span className="font-mono text-xs">@{name}</span>
            <input
              aria-label={t.probeOf(name)}
              inputMode="decimal"
              value={probe[name]}
              onChange={(event) => setProbe({ ...probe, [name]: event.target.value })}
              className={`${box} w-16 text-right tabular-nums`}
            />
          </label>
        ))}
      </div>

      <ol className="flex flex-col gap-2">
        {draft.steps.map((step, index) => {
          const result = probeText(step, sample);
          return (
            <li
              key={step.key}
              className="border-wiki-border rounded-wiki flex flex-col gap-1 border p-2"
            >
              <div className="flex flex-wrap items-center gap-1">
                <input
                  aria-label={t.stepName(step.label)}
                  value={step.label}
                  maxLength={40}
                  onChange={(event) =>
                    change(updateStep(draft, index, { label: event.target.value }))
                  }
                  className={`${box} w-32`}
                />
                <select
                  aria-label={t.stepJoin(step.label)}
                  value={step.join}
                  onChange={(event) =>
                    change(updateStep(draft, index, { join: event.target.value as EffectJoin }))
                  }
                  className={box}
                >
                  {effectJoins.map((join) => (
                    <option key={join} value={join}>
                      {t.joins[join]}
                    </option>
                  ))}
                </select>
                <input
                  aria-label={t.stepFormula(step.label)}
                  value={step.formula}
                  maxLength={200}
                  onChange={(event) =>
                    change(updateStep(draft, index, { formula: event.target.value }))
                  }
                  className={`${box} w-48 font-mono text-xs`}
                />
                <span className="ml-auto flex items-center">
                  <button
                    type="button"
                    aria-label={t.moveUp(step.label)}
                    disabled={index === 0}
                    onClick={() => change(moveStep(draft, index, index - 1))}
                    className={iconButton}
                  >
                    <ArrowUpIcon size={14} aria-hidden />
                  </button>
                  <button
                    type="button"
                    aria-label={t.moveDown(step.label)}
                    disabled={index === draft.steps.length - 1}
                    onClick={() => change(moveStep(draft, index, index + 1))}
                    className={iconButton}
                  >
                    <ArrowDownIcon size={14} aria-hidden />
                  </button>
                  <button
                    type="button"
                    aria-label={t.removeStep(step.label)}
                    disabled={draft.steps.length <= 1}
                    onClick={() => change(removeStep(draft, index))}
                    className={iconButton}
                  >
                    <TrashIcon size={14} aria-hidden />
                  </button>
                </span>
              </div>
              <p className="text-xs">
                <span className="text-wiki-muted font-mono">@{step.key}</span>
                {" · "}
                {result.ok ? (
                  <span>
                    {t.result}: <span className="tabular-nums">{result.text}</span>
                  </span>
                ) : (
                  <span role="alert" className="text-wiki-danger">
                    {result.message}
                  </span>
                )}
              </p>
            </li>
          );
        })}
      </ol>

      <div className="flex flex-wrap items-center gap-3 text-sm">
        <button
          type="button"
          disabled={draft.steps.length >= MAX_EFFECT_STEPS}
          onClick={() => change(addStep(draft, t.newStep))}
          className="text-wiki-link flex items-center gap-1 hover:underline disabled:opacity-50"
        >
          <PlusIcon size={14} aria-hidden /> {t.addStep}
        </button>
        <button
          type="button"
          onClick={() => change(restoreFactory())}
          className="text-wiki-link hover:underline"
        >
          {t.restoreFactory}
        </button>
        {onReset && (
          <button
            type="button"
            disabled={busy}
            onClick={() => run(onReset)}
            className="text-wiki-link hover:underline disabled:opacity-50"
          >
            {t.backToWorld}
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() => run(() => saveRecipe(draft, onSave))}
          className="border-wiki-border bg-wiki-accent text-wiki-bg rounded-wiki ml-auto border px-3 py-0.5 font-semibold disabled:opacity-50"
        >
          {t.save}
        </button>
      </div>
      {saved && (
        <p role="status" className="text-wiki-muted text-xs">
          {t.saved}
        </p>
      )}
      {error && (
        <p role="alert" className="text-wiki-danger text-xs">
          {error}
        </p>
      )}
    </div>
  );
}
