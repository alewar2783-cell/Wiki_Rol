"use client";

import { PlusIcon } from "@/components/icons/plus";
import { TrashIcon } from "@/components/icons/trash";
import { useRef, useState, useTransition } from "react";
import { es } from "@/i18n/es";
import { type EffectTarget, effectNumberText } from "@/lib/sheets/effects";
import type { EffectRecipe } from "@/lib/sheets/effects-recipe";
import type { EffectOutcome } from "@/server/actions/effects";
import {
  type EditableLine,
  commitNewLine,
  type EffectLineInput,
  parseEffectValue,
  removeAt,
  replaceAt,
  rowProblems,
  saveInputs,
  valueFieldText,
  visibleLines,
} from "./effect-lines-model";

const box =
  "border-wiki-border bg-wiki-bg rounded-wiki min-w-0 border px-1.5 py-0.5 text-sm disabled:opacity-60";
const iconButton =
  "text-wiki-muted hover:text-wiki-text hover:bg-wiki-hover rounded-wiki p-[5px] disabled:opacity-40";

/** El valor de un renglón: se guarda al salir del campo y un aviso en tiempo real no pisa lo que se escribe. */
function ValueBox({
  label,
  value,
  onCommit,
  onInvalid,
}: {
  label: string;
  value: number;
  onCommit: (value: number) => void;
  onInvalid: () => void;
}) {
  const incoming = effectNumberText(value);
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(incoming);
  const [atFocus, setAtFocus] = useState(incoming);
  const cancelled = useRef(false);
  return (
    <input
      aria-label={label}
      inputMode="decimal"
      value={valueFieldText(focused, draft, value)}
      onFocus={() => {
        setDraft(incoming);
        setAtFocus(incoming);
        setFocused(true);
      }}
      onChange={(event) => setDraft(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
        if (event.key === "Escape") {
          cancelled.current = true;
          event.currentTarget.blur();
        }
      }}
      onBlur={() => {
        setFocused(false);
        if (cancelled.current) {
          cancelled.current = false;
          return;
        }
        if (draft === atFocus) return;
        const parsed = parseEffectValue(draft);
        if (parsed.ok) onCommit(parsed.value);
        else onInvalid();
      }}
      className={`${box} w-20 text-right tabular-nums`}
    />
  );
}

/**
 * Los renglones de un origen (un objeto, un estado, un temporal…): cada uno cambia un número según un
 * paso de la receta. Guarda solo, al salir del campo. Quien no puede cambiarlos los ve como una lista.
 */
export function EffectLinesEditor({
  lines,
  targets,
  recipe,
  canHide,
  readOnly,
  onSave,
}: {
  /** Tal como llegan: los anónimos no se muestran. */
  lines: readonly EditableLine[];
  targets: readonly EffectTarget[];
  recipe: EffectRecipe;
  /** Solo el GM oculta el origen de un renglón. */
  canHide: boolean;
  readOnly: boolean;
  onSave: (lines: EffectLineInput[]) => Promise<EffectOutcome>;
}) {
  const t = es.effects.editor;
  // Lo recién guardado se ve al instante; cuando llegan los renglones nuevos, se suelta
  const [seen, setSeen] = useState(lines);
  const [local, setLocal] = useState<EditableLine[] | null>(null);
  if (seen !== lines) {
    setSeen(lines);
    setLocal(null);
  }
  const rows = local ?? visibleLines(lines);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState({ target: "", step: "", valueText: "" });
  const [, startTransition] = useTransition();

  const commit = (next: EditableLine[]) => {
    setError(null);
    setLocal(next);
    startTransition(async () => {
      const outcome = await onSave(saveInputs(next, canHide));
      if (!outcome.ok) {
        setError(outcome.error);
        setLocal(null);
      }
    });
  };

  const targetLabel = (key: string) => targets.find((target) => target.key === key)?.label ?? key;
  const stepLabel = (key: string) => recipe.steps.find((step) => step.key === key)?.label ?? key;
  const sign = (value: number) =>
    value > 0 ? `+${effectNumberText(value)}` : effectNumberText(value);

  if (readOnly) {
    return rows.length === 0 ? (
      <p className="text-wiki-muted text-sm">{t.none}</p>
    ) : (
      <ul className="flex flex-col gap-0.5 text-sm">
        {rows.map((line, index) => (
          <li key={index}>
            {targetLabel(line.target)} · {stepLabel(line.step)} · {sign(line.value)}
          </li>
        ))}
      </ul>
    );
  }

  const startAdding = () => {
    setError(null);
    setDraft({ target: targets[0]?.key ?? "", step: recipe.steps[0]?.key ?? "", valueText: "" });
    setAdding(true);
  };

  return (
    <div className="flex flex-col gap-1.5">
      {rows.length === 0 && !adding && <p className="text-wiki-muted text-sm">{t.none}</p>}
      {rows.map((line, index) => {
        const problems = rowProblems(line, targets, recipe);
        return (
          <div key={index} className="flex flex-col gap-0.5">
            <div className="flex flex-wrap items-center gap-1">
              <select
                aria-label={t.targetOf(targetLabel(line.target))}
                value={line.target}
                onChange={(event) => commit(replaceAt(rows, index, { target: event.target.value }))}
                className={`${box} max-w-40`}
              >
                {problems.target && <option value={line.target}>{line.target}</option>}
                {targets.map((target) => (
                  <option key={target.key} value={target.key}>
                    {target.label}
                  </option>
                ))}
              </select>
              <select
                aria-label={t.stepOf(targetLabel(line.target))}
                value={line.step}
                onChange={(event) => commit(replaceAt(rows, index, { step: event.target.value }))}
                className={box}
              >
                {problems.step && <option value={line.step}>{line.step}</option>}
                {recipe.steps.map((step) => (
                  <option key={step.key} value={step.key}>
                    {step.label}
                  </option>
                ))}
              </select>
              <ValueBox
                label={t.valueOf(targetLabel(line.target))}
                value={line.value}
                onCommit={(value) => commit(replaceAt(rows, index, { value }))}
                onInvalid={() => setError(t.invalidValue)}
              />
              {canHide && (
                <label
                  className="text-wiki-muted flex items-center gap-1 text-xs"
                  title={t.hiddenHint}
                >
                  <input
                    type="checkbox"
                    checked={line.hidden}
                    onChange={(event) =>
                      commit(replaceAt(rows, index, { hidden: event.target.checked }))
                    }
                  />
                  {t.hidden}
                </label>
              )}
              <button
                type="button"
                aria-label={t.remove(targetLabel(line.target))}
                onClick={() => commit(removeAt(rows, index))}
                className={iconButton}
              >
                <TrashIcon size={14} aria-hidden />
              </button>
            </div>
            {problems.target && (
              <p role="status" className="text-wiki-warning text-xs">
                {t.missingTarget}
              </p>
            )}
            {problems.step && (
              <p role="status" className="text-wiki-warning text-xs">
                {t.missingStep}
              </p>
            )}
          </div>
        );
      })}
      {adding ? (
        <form
          className="flex flex-wrap items-center gap-1"
          onSubmit={(event) => {
            event.preventDefault();
            const result = commitNewLine(rows, draft);
            if (!result.ok) {
              setError(result.error);
              return;
            }
            setAdding(false);
            commit(result.lines);
          }}
        >
          <select
            aria-label={t.target}
            value={draft.target}
            onChange={(event) => setDraft({ ...draft, target: event.target.value })}
            className={`${box} max-w-40`}
          >
            {targets.map((target) => (
              <option key={target.key} value={target.key}>
                {target.label}
              </option>
            ))}
          </select>
          <select
            aria-label={t.step}
            value={draft.step}
            onChange={(event) => setDraft({ ...draft, step: event.target.value })}
            className={box}
          >
            {recipe.steps.map((step) => (
              <option key={step.key} value={step.key}>
                {step.label}
              </option>
            ))}
          </select>
          <input
            autoFocus
            aria-label={t.value}
            placeholder={t.value}
            inputMode="decimal"
            value={draft.valueText}
            onChange={(event) => setDraft({ ...draft, valueText: event.target.value })}
            className={`${box} w-20 text-right tabular-nums`}
          />
          <button type="submit" className="text-wiki-link text-sm hover:underline">
            {t.confirmAdd}
          </button>
          <button
            type="button"
            onClick={() => setAdding(false)}
            className="text-wiki-muted text-sm hover:underline"
          >
            {t.cancel}
          </button>
        </form>
      ) : targets.length === 0 ? (
        <p className="text-wiki-muted text-xs">{t.noTargets}</p>
      ) : (
        <button
          type="button"
          onClick={startAdding}
          className="text-wiki-link flex items-center gap-1 self-start text-sm hover:underline"
        >
          <PlusIcon size={14} aria-hidden /> {t.add}
        </button>
      )}
      {error && (
        <p role="alert" className="text-wiki-danger text-xs">
          {error}
        </p>
      )}
    </div>
  );
}
