"use client";

import { DiceFiveIcon } from "@/components/icons/dice-five";
import { EyeSlashIcon } from "@/components/icons/eye-slash";
import { LockSimpleIcon } from "@/components/icons/lock-simple";
import { MinusIcon } from "@/components/icons/minus";
import { PlusIcon } from "@/components/icons/plus";
import { SlidersHorizontalIcon } from "@/components/icons/sliders-horizontal";
import { TrashIcon } from "@/components/icons/trash";
import { type KeyboardEvent, useRef, useState } from "react";
import { es } from "@/i18n/es";
import type { EffectRecipe } from "@/lib/sheets/effects-recipe";
import type { EffectOutcome } from "@/server/actions/effects";
import { type Breakdown, type EffectTarget, effectNumberText } from "@/lib/sheets/effects";
import { atLeastZero } from "@/lib/sheets/inventory";
import {
  applyIncomingValue,
  type FieldDisplay,
  parseAtLeast,
  type SheetField,
} from "@/lib/sheets/variables";
import type { EditableLine, EffectLineInput } from "./effects/effect-lines-model";
import { EffectMark } from "./effects/effect-mark";
import { SheetStatusEffects, templateEffectsOf } from "./effects/status-effects";
import { NegativeMark } from "./abilities/negative-mark";

// Un campo de la ficha. Se edita en el lugar y se guarda solo al salir del campo (o con − y +).
// Mientras alguien escribe, un aviso en tiempo real no pisa lo que está escribiendo.

export type FieldPatch = Record<string, unknown>;

/** Los efectos de un estado en la ficha: lo suyo en esta ficha y con qué se editan. */
export type StatusEffectsProps = {
  lines: readonly EditableLine[];
  targets: readonly EffectTarget[];
  recipe: EffectRecipe;
  onSave: (lines: EffectLineInput[]) => Promise<EffectOutcome>;
};

export type FieldActions = {
  onChange: (fieldId: string, patch: FieldPatch) => void;
  onError: (fieldId: string, message: string) => void;
  onHide: (fieldId: string, hidden: boolean) => void;
  onDelete: (fieldId: string) => void;
  onUpdate: (fieldId: string, label: string, formula: string | undefined) => void;
};

const numberText = (value: unknown) =>
  typeof value === "number" ? String(value).replace(".", ",") : "";
const asNumber = (value: unknown) => (typeof value === "number" ? value : null);

const box =
  "border-wiki-border bg-wiki-bg rounded-wiki border px-1.5 py-0.5 text-sm disabled:opacity-60";
const iconButton =
  "text-wiki-muted hover:text-wiki-text hover:bg-wiki-hover rounded-wiki p-1 disabled:opacity-40";

export function NumberBox({
  label,
  value,
  disabled,
  min,
  onCommit,
  onInvalid,
}: {
  label: string;
  value: unknown;
  disabled: boolean;
  /** Lo que se escribe por debajo es un error, y no se guarda. */
  min?: number;
  onCommit: (value: number | null) => void;
  onInvalid: () => void;
}) {
  const incoming = numberText(value);
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(incoming);
  // Solo se guarda lo que la persona cambió: entrar y salir no deshace lo que cambió otro mientras
  const [atFocus, setAtFocus] = useState(incoming);
  const cancelled = useRef(false);
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") event.currentTarget.blur();
    if (event.key === "Escape") {
      cancelled.current = true;
      event.currentTarget.blur();
    }
  };
  return (
    <input
      aria-label={label}
      inputMode="decimal"
      disabled={disabled}
      value={applyIncomingValue(focused, draft, incoming)}
      onFocus={() => {
        setDraft(incoming);
        setAtFocus(incoming);
        setFocused(true);
      }}
      onChange={(event) => setDraft(event.target.value)}
      onKeyDown={onKeyDown}
      onBlur={() => {
        setFocused(false);
        if (cancelled.current) {
          cancelled.current = false;
          return;
        }
        if (draft === atFocus) return;
        const parsed = parseAtLeast(draft, min);
        if (parsed.ok) onCommit(parsed.value);
        else onInvalid();
      }}
      className={`${box} w-16 text-right tabular-nums`}
    />
  );
}

export function TextBox({
  label,
  value,
  disabled,
  multiline,
  onCommit,
}: {
  label: string;
  value: string;
  disabled: boolean;
  multiline: boolean;
  onCommit: (value: string) => void;
}) {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(value);
  const [atFocus, setAtFocus] = useState(value);
  const shared = {
    "aria-label": label,
    disabled,
    value: applyIncomingValue(focused, draft, value),
    onFocus: () => {
      setDraft(value);
      setAtFocus(value);
      setFocused(true);
    },
    onBlur: () => {
      setFocused(false);
      if (draft !== atFocus) onCommit(draft);
    },
  };
  return multiline ? (
    <textarea
      {...shared}
      rows={4}
      onChange={(event) => setDraft(event.target.value)}
      className={`${box} w-full resize-y`}
    />
  ) : (
    <input
      {...shared}
      onChange={(event) => setDraft(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
      }}
      className={`${box} w-full min-w-0 pane-sm:w-44`}
    />
  );
}

export function Stepper({
  label,
  disabled,
  current,
  step,
  onStep,
}: {
  label: string;
  disabled: boolean;
  current: number | null;
  step: number;
  onStep: (value: number) => void;
}) {
  const go = (direction: 1 | -1) =>
    onStep(Math.round(((current ?? 0) + direction * step) * 1e6) / 1e6);
  return (
    <>
      <button
        type="button"
        aria-label={es.sheets.decrease(label)}
        disabled={disabled}
        onClick={() => go(-1)}
        className={iconButton}
      >
        <MinusIcon size={14} aria-hidden />
      </button>
      <button
        type="button"
        aria-label={es.sheets.increase(label)}
        disabled={disabled}
        onClick={() => go(1)}
        className={iconButton}
      >
        <PlusIcon size={14} aria-hidden />
      </button>
    </>
  );
}

function RollButton({ label, formula }: { label: string; formula: string }) {
  return (
    <button
      type="button"
      data-dice-formula={formula}
      data-dice-label={es.sheets.roll(label)}
      aria-label={es.sheets.roll(label)}
      title={es.sheets.rollHint}
      className={iconButton}
    >
      <DiceFiveIcon size={14} aria-hidden />
    </button>
  );
}

const MAX_PIPS = 40;

/** Una cifra cualquiera para sumar o restar de golpe (restarse 300 de vida sin tocar el «−» 300 veces). */
function QuickDelta({
  label,
  current,
  onApply,
}: {
  label: string;
  current: number | null;
  onApply: (value: number) => void;
}) {
  const [amount, setAmount] = useState("");
  const parsed = Number(amount.replace(",", "."));
  const valid = amount.trim() !== "" && Number.isFinite(parsed) && parsed > 0;
  const apply = (sign: 1 | -1) => {
    if (!valid) return;
    onApply((current ?? 0) + sign * parsed);
    setAmount("");
  };
  return (
    <form
      className="flex flex-wrap items-center gap-1 text-xs"
      onSubmit={(event) => {
        event.preventDefault();
        apply(-1);
      }}
    >
      {[-10, -5, 5, 10].map((step) => (
        <button
          key={step}
          type="button"
          aria-label={es.sheets.quickDelta.step(label, step)}
          onClick={() => onApply((current ?? 0) + step)}
          className={`${box} hover:bg-wiki-hover tabular-nums`}
        >
          {step > 0 ? `+${step}` : `−${-step}`}
        </button>
      ))}
      <input
        inputMode="decimal"
        value={amount}
        onChange={(event) => setAmount(event.target.value)}
        aria-label={es.sheets.quickDelta.amount(label)}
        placeholder={es.sheets.quickDelta.placeholder}
        className={`${box} w-16 text-right tabular-nums`}
      />
      <button
        type="button"
        disabled={!valid}
        onClick={() => apply(-1)}
        className={`${box} hover:bg-wiki-hover`}
      >
        {es.sheets.quickDelta.subtract}
      </button>
      <button
        type="button"
        disabled={!valid}
        onClick={() => apply(1)}
        className={`${box} hover:bg-wiki-hover`}
      >
        {es.sheets.quickDelta.add}
      </button>
    </form>
  );
}

function ResourceControl({
  field,
  display,
  canEdit,
  actions,
  maxBreakdown,
  onOpenBreakdown,
}: {
  field: SheetField;
  display: FieldDisplay;
  canEdit: boolean;
  actions: FieldActions;
  /** Cómo cambian los efectos el máximo, si lo cambian. */
  maxBreakdown: Breakdown | null;
  onOpenBreakdown: (breakdown: Breakdown) => void;
}) {
  const current = asNumber(field.value.current);
  const max = asNumber(field.value.max);
  const shownMax =
    display.kind === "value" ? Number(display.text.split("/")[1]?.replace(",", ".")) : NaN;
  // Un máximo calculado que no se puede mostrar no cae en el número guardado: sería uno viejo
  const limit = Number.isFinite(shownMax) ? shownMax : field.formula ? 0 : (max ?? 0);
  const invalid = () => actions.onError(field.id, es.sheets.errors.invalid);
  const way = field.config.display ?? "bar";
  return (
    <div className="flex w-full flex-col gap-1">
      <div className="flex items-center justify-between gap-1">
        <span className="text-sm font-semibold">{field.label}</span>
        {canEdit ? (
          <span className="flex items-center gap-1">
            <Stepper
              label={field.label}
              disabled={false}
              current={current}
              step={field.config.step ?? 1}
              onStep={(value) => actions.onChange(field.id, { current: value })}
            />
            <NumberBox
              label={field.label}
              value={current}
              disabled={false}
              onCommit={(value) => actions.onChange(field.id, { current: value })}
              onInvalid={invalid}
            />
            <span className="text-wiki-muted">/</span>
            {display.kind === "locked" ? (
              <LockSimpleIcon size={12} aria-label={es.sheets.locked} />
            ) : field.formula ? (
              <span className="tabular-nums">
                {display.kind === "value" ? numberText(limit) : "—"}
              </span>
            ) : (
              <NumberBox
                label={es.sheets.maxOf(field.label)}
                value={maxBreakdown ? maxBreakdown.base : max}
                disabled={false}
                onCommit={(value) => actions.onChange(field.id, { max: value })}
                onInvalid={invalid}
              />
            )}
            {maxBreakdown && (
              <>
                <span className="text-sm tabular-nums">
                  → {effectNumberText(maxBreakdown.result)}
                </span>
                <EffectMark breakdown={maxBreakdown} onOpen={onOpenBreakdown} />
              </>
            )}
            <NegativeMark current={current} />
          </span>
        ) : (
          <span className="flex items-center gap-1 text-sm tabular-nums">
            {display.kind === "value" && display.text}
            {display.kind === "locked" && (
              <LockSimpleIcon size={12} aria-label={es.sheets.locked} />
            )}
            {display.kind === "error" && "—"}
            <NegativeMark current={current} />
            {maxBreakdown && <EffectMark breakdown={maxBreakdown} onOpen={onOpenBreakdown} />}
          </span>
        )}
      </div>
      {canEdit && (
        <QuickDelta
          label={field.label}
          current={current}
          onApply={(value) => actions.onChange(field.id, { current: value })}
        />
      )}
      {way === "bar" && limit > 0 && (
        <div
          role="progressbar"
          aria-label={field.label}
          aria-valuemin={0}
          aria-valuemax={limit}
          aria-valuenow={current ?? 0}
          className="bg-wiki-hover h-2.5 overflow-hidden rounded-full"
        >
          <div
            className="bg-wiki-accent h-full"
            style={{ width: `${Math.min(100, Math.max(0, ((current ?? 0) / limit) * 100))}%` }}
          />
        </div>
      )}
      {way === "pips" && limit > 0 && (
        <div className="flex flex-wrap gap-1">
          {Array.from({ length: Math.min(limit, MAX_PIPS) }, (_, index) => {
            const on = index < (current ?? 0);
            return (
              <button
                key={index}
                type="button"
                role="checkbox"
                aria-checked={on}
                aria-label={es.sheets.pip(field.label, index + 1)}
                disabled={!canEdit}
                onClick={() =>
                  actions.onChange(field.id, {
                    current: on && index + 1 === current ? index : index + 1,
                  })
                }
                className={`border-wiki-border size-4 rounded-full border ${on ? "bg-wiki-accent" : "bg-wiki-bg"}`}
              />
            );
          })}
        </div>
      )}
      {display.kind === "error" && <FieldError message={display.message} />}
    </div>
  );
}

/** Nombre, fórmula, ocultar y quitar: lo que no se toca durante la partida. */
function FieldTools({
  field,
  isGm,
  canManage,
  actions,
  statusEffects,
}: {
  field: SheetField;
  isGm: boolean;
  canManage: boolean;
  actions: FieldActions;
  statusEffects: StatusEffectsProps | null;
}) {
  const [label, setLabel] = useState(field.label);
  const [formula, setFormula] = useState(field.formula ?? "");
  const hasFormula = field.kind === "number" || field.kind === "resource";
  return (
    <details name="sheet-field-tools" className="relative">
      <summary aria-label={es.sheets.fieldTools(field.label)} className={`${iconButton} list-none`}>
        <SlidersHorizontalIcon size={14} aria-hidden />
      </summary>
      <div
        className={`border-wiki-border bg-wiki-canvas rounded-wiki absolute right-0 z-20 mt-1 flex flex-col gap-2 border p-2 text-sm shadow-md ${
          statusEffects ? "w-80 max-w-[90vw]" : "w-60"
        }`}
      >
        {canManage && (
          <form
            className="flex flex-col gap-1"
            onSubmit={(event) => {
              event.preventDefault();
              actions.onUpdate(field.id, label, hasFormula ? formula : undefined);
            }}
          >
            <label className="flex flex-col gap-0.5">
              {es.sheets.fieldName}
              <input
                value={label}
                onChange={(event) => setLabel(event.target.value)}
                className={box}
              />
            </label>
            {hasFormula && (
              <label className="flex flex-col gap-0.5">
                {field.kind === "resource" ? es.sheets.maxFormula : es.sheets.formula}
                <input
                  value={formula}
                  onChange={(event) => setFormula(event.target.value)}
                  placeholder="@fuerza + 1"
                  className={box}
                />
              </label>
            )}
            <p className="text-wiki-muted text-xs">@{field.key}</p>
            <button type="submit" className="text-wiki-link self-start hover:underline">
              {es.sheets.save}
            </button>
          </form>
        )}
        {statusEffects && (
          <SheetStatusEffects
            templateEffects={templateEffectsOf(field.config)}
            lines={statusEffects.lines}
            targets={statusEffects.targets}
            recipe={statusEffects.recipe}
            isGm={isGm}
            onSave={statusEffects.onSave}
          />
        )}
        {isGm && (
          <button
            type="button"
            onClick={() => actions.onHide(field.id, !field.isHidden)}
            className="text-wiki-link self-start hover:underline"
          >
            {field.isHidden ? es.sheets.show(field.label) : es.sheets.hide(field.label)}
          </button>
        )}
        {canManage && (
          <button
            type="button"
            onClick={() => actions.onDelete(field.id)}
            className="text-wiki-danger flex items-center gap-1 self-start hover:underline"
          >
            <TrashIcon size={12} aria-hidden /> {es.sheets.remove(field.label)}
          </button>
        )}
      </div>
    </details>
  );
}

export function SheetFieldView({
  field,
  display,
  canEdit,
  isGm,
  rollFormula,
  multiline,
  error,
  actions,
  breakdown,
  maxBreakdown,
  onOpenBreakdown,
  statusEffects,
}: {
  field: SheetField;
  display: FieldDisplay;
  canEdit: boolean;
  isGm: boolean;
  /** La tirada de un stat; null si no se tira. */
  rollFormula: string | null;
  /** El texto va en un cuadro grande (trasfondo). */
  multiline: boolean;
  error: string | undefined;
  actions: FieldActions;
  /** Cómo cambian los efectos este número (un dado: su bono), si lo cambian. */
  breakdown: Breakdown | null;
  /** Lo mismo para el máximo de un recurso. */
  maxBreakdown: Breakdown | null;
  onOpenBreakdown: (breakdown: Breakdown) => void;
  /** Solo un estado: sus efectos en esta ficha. */
  statusEffects: StatusEffectsProps | null;
}) {
  const invalid = () => actions.onError(field.id, es.sheets.errors.invalid);
  // El dueño cambia lo propio; lo del molde, solo el GM
  const canManage = canEdit && (isGm || field.origin === "player");
  // Los efectos de un estado también los suma el dueño, aunque el estado sea del molde
  const tools =
    canEdit && (canManage || isGm || statusEffects) ? (
      <FieldTools
        field={field}
        isGm={isGm}
        canManage={canManage}
        actions={actions}
        statusEffects={statusEffects}
      />
    ) : null;

  let control;
  switch (field.kind) {
    case "number": {
      const fromFormula = Boolean(field.formula);
      const isCoin = field.config.coin_value !== undefined;
      const patch = (value: number | null) =>
        isCoin
          ? { number: atLeastZero(value) }
          : fromFormula
            ? { override: value }
            : { number: value };
      const unit = field.config.unit;
      const overridden = display.kind === "value" && display.overridden;
      // Con efectos, lo que se edita es la base; el resultado se muestra aparte, con su marca
      const shown = breakdown ? breakdown.base : display.kind === "value" ? display.number : null;
      control =
        display.kind === "locked" ? (
          <LockSimpleIcon size={14} aria-label={es.sheets.locked} className="text-wiki-muted" />
        ) : canEdit ? (
          <span className="flex items-center gap-1">
            {overridden && (
              <button
                type="button"
                onClick={() => actions.onChange(field.id, { override: null })}
                className="text-wiki-link text-xs hover:underline"
              >
                {es.sheets.removeOverride}
              </button>
            )}
            {fromFormula && !overridden && (
              <span title={field.formula ?? ""} className="text-wiki-muted text-xs">
                ƒ
              </span>
            )}
            <Stepper
              label={field.label}
              disabled={false}
              current={shown}
              step={field.config.step ?? 1}
              onStep={(value) => actions.onChange(field.id, patch(value))}
            />
            <NumberBox
              label={field.label}
              value={shown}
              disabled={false}
              min={isCoin ? 0 : undefined}
              onCommit={(value) => actions.onChange(field.id, patch(value))}
              onInvalid={invalid}
            />
            {breakdown && (
              <>
                <span className="text-sm tabular-nums">→ {effectNumberText(breakdown.result)}</span>
                <EffectMark breakdown={breakdown} onOpen={onOpenBreakdown} />
              </>
            )}
            {unit && <span className="text-wiki-muted text-xs">{unit}</span>}
            {rollFormula && !unit && <RollButton label={field.label} formula={rollFormula} />}
          </span>
        ) : (
          <span className="flex items-center gap-1 text-sm tabular-nums">
            {display.kind === "value" ? display.text : ""}
            {breakdown && <EffectMark breakdown={breakdown} onOpen={onOpenBreakdown} />}
          </span>
        );
      break;
    }
    case "resource":
      return (
        <div className="flex items-start gap-1 py-1">
          <ResourceControl
            field={field}
            display={display}
            canEdit={canEdit}
            actions={actions}
            maxBreakdown={maxBreakdown}
            onOpenBreakdown={onOpenBreakdown}
          />
          {tools}
          {error && <FieldError message={error} />}
        </div>
      );
    case "training": {
      const current = asNumber(field.value.current);
      const target = asNumber(field.value.target);
      const ready = target !== null && current !== null && current >= target;
      control = canEdit ? (
        <span className="flex items-center gap-1">
          {ready && (
            <span role="status" className="text-wiki-warning text-xs">
              {es.sheets.trainingReady}
            </span>
          )}
          <NumberBox
            label={field.label}
            value={current}
            disabled={false}
            onCommit={(value) => actions.onChange(field.id, { current: value })}
            onInvalid={invalid}
          />
          <span className="text-wiki-muted">/</span>
          <NumberBox
            label={es.sheets.targetOf(field.label)}
            value={target}
            disabled={false}
            onCommit={(value) => actions.onChange(field.id, { target: value })}
            onInvalid={invalid}
          />
        </span>
      ) : (
        <span className="text-sm tabular-nums">{display.kind === "value" ? display.text : ""}</span>
      );
      break;
    }
    case "dice": {
      const notation = typeof field.value.notation === "string" ? field.value.notation : "";
      control = (
        <span className="flex items-center gap-1">
          {canEdit ? (
            <TextBox
              label={field.label}
              value={notation}
              disabled={false}
              multiline={false}
              onCommit={(value) => actions.onChange(field.id, { notation: value })}
            />
          ) : (
            <span className="text-sm">{notation}</span>
          )}
          {breakdown && (
            <>
              <span className="text-sm tabular-nums">
                {breakdown.result < 0 ? "−" : "+"}
                {effectNumberText(Math.abs(breakdown.result))}
              </span>
              <EffectMark breakdown={breakdown} onOpen={onOpenBreakdown} />
            </>
          )}
          {canEdit && notation && <RollButton label={field.label} formula={`@${field.key}`} />}
        </span>
      );
      break;
    }
    case "text": {
      const text = typeof field.value.text === "string" ? field.value.text : "";
      if (multiline) {
        return (
          <div className="flex flex-col gap-1 py-1">
            <span className="flex items-center justify-between text-sm">
              {field.label} {tools}
            </span>
            {canEdit ? (
              <TextBox
                label={field.label}
                value={text}
                disabled={false}
                multiline
                onCommit={(value) => actions.onChange(field.id, { text: value })}
              />
            ) : (
              <p className="text-sm whitespace-pre-wrap">{text}</p>
            )}
            {error && <FieldError message={error} />}
          </div>
        );
      }
      control = canEdit ? (
        <TextBox
          label={field.label}
          value={text}
          disabled={false}
          multiline={false}
          onCommit={(value) => actions.onChange(field.id, { text: value })}
        />
      ) : (
        <span className="text-sm">{text}</span>
      );
      break;
    }
    case "slot":
      control = (
        <span className="text-sm tabular-nums">{display.kind === "value" ? display.text : ""}</span>
      );
      break;
    case "checkbox":
      control = (
        <input
          type="checkbox"
          aria-label={field.label}
          disabled={!canEdit}
          checked={field.value.checked === true}
          onChange={(event) => actions.onChange(field.id, { checked: event.target.checked })}
        />
      );
      break;
    case "status": {
      const on = field.value.on === true;
      return (
        <div className="inline-flex items-center gap-0.5 py-0.5">
          <button
            type="button"
            role="checkbox"
            aria-checked={on}
            aria-label={field.label}
            disabled={!canEdit}
            onClick={() => actions.onChange(field.id, { on: !on })}
            className={`border-wiki-border rounded-full border px-2 py-0.5 text-xs ${
              on ? "bg-wiki-accent text-wiki-bg" : "bg-wiki-bg text-wiki-muted"
            }`}
          >
            {field.label}
          </button>
          {tools}
          {error && <FieldError message={error} />}
        </div>
      );
    }
  }

  return (
    <div className="flex flex-col py-0.5">
      <div className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-1 text-sm">
          {field.label}
          {field.isHidden && (
            <EyeSlashIcon size={12} aria-label={es.sheets.hidden} className="text-wiki-muted" />
          )}
        </span>
        <span className="flex items-center gap-1">
          {control}
          {tools}
        </span>
      </div>
      {display.kind === "error" && <FieldError message={display.message} />}
      {error && <FieldError message={error} />}
    </div>
  );
}

function FieldError({ message }: { message: string }) {
  return (
    <p role="alert" className="text-wiki-danger text-xs">
      {message}
    </p>
  );
}
