"use client";

import { DiceFiveIcon } from "@/components/icons/dice-five";
import { EyeSlashIcon } from "@/components/icons/eye-slash";
import { HeartFillIcon } from "@/components/icons/heart-fill";
import { LightningFillIcon } from "@/components/icons/lightning-fill";
import { CaretDownIcon } from "@/components/icons/caret-down";
import { LockSimpleIcon } from "@/components/icons/lock-simple";
import { MinusIcon } from "@/components/icons/minus";
import { PencilSimpleIcon } from "@/components/icons/pencil-simple";
import { PlusIcon } from "@/components/icons/plus";
import { SlidersHorizontalIcon } from "@/components/icons/sliders-horizontal";
import { TrashIcon } from "@/components/icons/trash";
import { type KeyboardEvent, type ReactNode, useRef, useState } from "react";
import { es } from "@/i18n/es";
import type { EffectRecipe } from "@/lib/sheets/effects-recipe";
import type { EffectOutcome } from "@/server/actions/effects";
import type { ResourceDisplay } from "@/lib/sheets/definition";
import { type FieldArrange, FieldArrangeTools } from "./arrange-tools";
import { MAX_PIPS, ResourcePips } from "./resource-pips";
import { type Breakdown, type EffectTarget, effectNumberText } from "@/lib/sheets/effects";
import { atLeastZero } from "@/lib/sheets/inventory";
import { parseShortcuts, shortcutText } from "@/lib/sheets/layout-prefs";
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
import { BarSettings, ColorDots, DisplayPicker } from "./bar-settings";
import { barColorOf, barColorVar } from "@/lib/sheets/resource-colors";
import { DiamondFillIcon } from "@/components/icons/diamond-fill";
import { FlameFillIcon } from "@/components/icons/flame-fill";
import type { IconComponent } from "@/components/icons/icon";
import { ShieldCheckIcon } from "@/components/icons/shield-check";
import { useSheetLayout } from "./use-sheet-layout";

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
  /** Cambia el nombre y cómo se ve (color, barra o contador) de una barra o de una moneda. */
  onConfigure: (fieldId: string, label: string, config: SheetField["config"]) => void;
  /** Cómo se ve un recurso para quien mira (barra, puntitos…); sin esto no se puede elegir. */
  onLook?: (fieldId: string, display: ResourceDisplay) => void;
};

const numberText = (value: unknown) =>
  typeof value === "number" ? String(value).replace(".", ",") : "";
const asNumber = (value: unknown) => (typeof value === "number" ? value : null);

const box =
  "border-wiki-glass-line bg-wiki-bg/45 focus:border-wiki-focus rounded-wiki border px-1.5 py-0.5 text-sm disabled:opacity-60";
const iconButton =
  "text-wiki-muted hover:text-wiki-text hover:bg-wiki-hover rounded-wiki p-[5px] disabled:opacity-40";

/** El valor grande de una tarjeta: se escribe encima, sin caja. */
const bigInput =
  "hover:bg-wiki-hover focus:bg-wiki-panel rounded-wiki -mx-1 w-full min-w-0 border-0 bg-transparent px-1 font-bold tabular-nums outline-none";

export function NumberBox({
  label,
  value,
  disabled,
  min,
  onCommit,
  onInvalid,
  className,
}: {
  label: string;
  value: unknown;
  disabled: boolean;
  /** Lo que se escribe por debajo es un error, y no se guarda. */
  min?: number;
  onCommit: (value: number | null) => void;
  onInvalid: () => void;
  /** Otro aspecto (por ejemplo, sin borde dentro de una pastilla). */
  className?: string;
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
      placeholder="—"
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
      className={className ?? `${box} w-16 text-right tabular-nums`}
    />
  );
}

/** Cuántas filas ocupa un texto, a ojo (unas 90 letras por renglón). */
const textRows = (text: string) =>
  Math.max(
    4,
    text.split("\n").reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / 90)), 0),
  );

export function TextBox({
  label,
  value,
  disabled,
  multiline,
  onCommit,
  className,
  autoFocus,
  placeholder,
}: {
  label: string;
  value: string;
  disabled: boolean;
  multiline: boolean;
  onCommit: (value: string) => void;
  /** Otro aspecto (por ejemplo, sin borde dentro de una pastilla). */
  className?: string;
  autoFocus?: boolean;
  placeholder?: string;
}) {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(value);
  const [atFocus, setAtFocus] = useState(value);
  const shared = {
    "aria-label": label,
    disabled,
    autoFocus,
    placeholder,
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
      // Se lee entero, sin barra propia; las filas son para el navegador que no conoce `field-sizing`
      rows={textRows(shared.value)}
      onChange={(event) => setDraft(event.target.value)}
      className={
        className ?? `${box} min-h-24 w-full resize-y leading-relaxed [field-sizing:content]`
      }
    />
  ) : (
    <input
      {...shared}
      onChange={(event) => setDraft(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
      }}
      className={className ?? `${box} w-full min-w-0 pane-sm:max-w-44`}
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

const RESOURCE_ICONS: readonly [RegExp, IconComponent][] = [
  [/^(vida|hp|pv|salud)/, HeartFillIcon],
  [/^(mana|mp|pm|magia|energia)/, LightningFillIcon],
  [/^(armadura|escudo|defensa)/, ShieldCheckIcon],
  [/^(poder|furia|ira|fuego)/, FlameFillIcon],
];

/** El ícono de una barra, por su nombre. */
function ResourceIcon({ fieldKey, color }: { fieldKey: string; color: string }) {
  const Icon = RESOURCE_ICONS.find(([name]) => name.test(fieldKey))?.[1] ?? DiamondFillIcon;
  return <Icon size={18} aria-hidden className="shrink-0" style={{ color }} />;
}

/** La barra de un recurso, con el color de su tipo y un degradado hacia el fondo. */
export function ResourceBar({
  label,
  current,
  limit,
  color,
  thin = false,
}: {
  label: string;
  current: number;
  limit: number;
  /** Un color del tema (`barColorVar`). */
  color: string;
  thin?: boolean;
}) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={limit}
      aria-valuenow={current}
      className={`bg-wiki-bg/45 border-wiki-glass-line relative overflow-hidden rounded-full border ${thin ? "h-1" : "h-[7px]"}`}
    >
      <div
        className="h-full rounded-full transition-[width]"
        style={{
          width: `${Math.min(100, Math.max(0, (current / limit) * 100))}%`,
          background: `linear-gradient(90deg, color-mix(in srgb, ${color} 40%, var(--wiki-bg)), ${color})`,
        }}
      />
    </div>
  );
}

/**
 * Sumar y restar: un campo con la cantidad, «−» y «+» a los costados, y atajos chicos debajo que cada
 * jugador arma a su gusto con el lápiz (restarse 300 de vida sin tocar el «−» 300 veces).
 */
function ResourceDelta({
  label,
  current,
  step,
  layoutId,
  fieldKey,
  onApply,
  extra,
}: {
  label: string;
  current: number | null;
  step: number;
  /** La ficha donde se recuerdan los atajos; sin ella no se editan. */
  layoutId: string | null;
  fieldKey: string;
  onApply: (value: number) => void;
  /** Un botón más, al final de los atajos. */
  extra?: ReactNode;
}) {
  const t = es.sheets.quickDelta;
  const layout = useSheetLayout(layoutId ?? "");
  const shortcuts = layout.shortcuts(fieldKey);
  const [amount, setAmount] = useState(numberText(step));
  const [editing, setEditing] = useState<string | null>(null);
  const parsed = Number(amount.replace(",", "."));
  const valid = amount.trim() !== "" && Number.isFinite(parsed) && parsed > 0;
  const apply = (sign: 1 | -1) => {
    if (!valid) return;
    onApply(Math.round(((current ?? 0) + sign * parsed) * 1e6) / 1e6);
  };
  const side =
    "bg-wiki-control border-wiki-glass-line text-wiki-muted hover:bg-wiki-hover rounded-wiki grid h-8 place-items-center border font-bold disabled:opacity-40 pointer-coarse:h-11";
  const draft = editing === null ? null : parseShortcuts(editing);
  return (
    <>
      <div className="grid grid-cols-[34px_minmax(0,1fr)_34px] gap-1">
        <button
          type="button"
          aria-label={es.sheets.decrease(label)}
          disabled={!valid}
          onClick={() => apply(-1)}
          className={`${side} hover:text-wiki-danger`}
        >
          <MinusIcon size={14} aria-hidden />
        </button>
        <input
          inputMode="decimal"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") apply(-1);
          }}
          aria-label={t.amount(label)}
          placeholder={t.placeholder}
          className="border-wiki-glass-line bg-wiki-bg/45 focus:border-wiki-focus rounded-wiki h-8 min-w-0 pointer-coarse:h-11 border text-center font-bold tabular-nums"
        />
        <button
          type="button"
          aria-label={es.sheets.increase(label)}
          disabled={!valid}
          onClick={() => apply(1)}
          className={`${side} hover:text-wiki-success`}
        >
          <PlusIcon size={14} aria-hidden />
        </button>
      </div>
      {editing === null ? (
        <div
          role="group"
          className="flex flex-wrap items-center gap-1"
          aria-label={t.shortcuts(label)}
        >
          {shortcuts.map((value, index) => (
            <button
              key={`${index}:${value}`}
              type="button"
              aria-label={t.step(label, value)}
              onClick={() => onApply(Math.round(((current ?? 0) + value) * 1e6) / 1e6)}
              className={`bg-wiki-control border-wiki-glass-line hover:bg-wiki-hover h-[26px] min-w-[38px] rounded-[7px] border px-1.5 text-xs font-bold tabular-nums pointer-coarse:h-11 ${value < 0 ? "text-wiki-danger" : "text-wiki-success"}`}
            >
              {shortcutText(value)}
            </button>
          ))}
          {layoutId && (
            <button
              type="button"
              aria-label={t.editShortcuts(label)}
              title={t.editShortcuts(label)}
              onClick={() => setEditing(shortcuts.map(shortcutText).join(", "))}
              className={`${iconButton} grid size-[26px] place-items-center pointer-coarse:size-11`}
            >
              <PencilSimpleIcon size={15} aria-hidden />
            </button>
          )}
          {extra}
        </div>
      ) : (
        <form
          className="flex items-center gap-1"
          onSubmit={(event) => {
            event.preventDefault();
            if (!draft) return;
            layout.setShortcuts(fieldKey, draft);
            setEditing(null);
          }}
        >
          <input
            autoFocus
            value={editing}
            onChange={(event) => setEditing(event.target.value)}
            aria-label={t.shortcuts(label)}
            title={t.shortcutsHint}
            aria-invalid={draft === null}
            className={`${box} h-[26px] min-w-0 flex-1 text-xs aria-invalid:border-wiki-danger`}
          />
          <button
            type="submit"
            disabled={!draft}
            className="bg-wiki-panel hover:bg-wiki-hover rounded-wiki h-7 px-2 text-xs font-semibold disabled:opacity-50"
          >
            {t.done}
          </button>
        </form>
      )}
    </>
  );
}

function ResourceControl({
  field,
  display,
  canEdit,
  actions,
  maxBreakdown,
  onOpenBreakdown,
  tools,
  layoutId,
  canManage,
}: {
  field: SheetField;
  display: FieldDisplay;
  canEdit: boolean;
  /** Puede cambiarle el nombre y el color, y quitarla. */
  canManage: boolean;
  actions: FieldActions;
  /** Cómo cambian los efectos el máximo, si lo cambian. */
  maxBreakdown: Breakdown | null;
  onOpenBreakdown: (breakdown: Breakdown) => void;
  tools: ReactNode;
  layoutId: string | null;
}) {
  const current = asNumber(field.value.current);
  const max = asNumber(field.value.max);
  const shownMax =
    display.kind === "value" ? Number(display.text.split("/")[1]?.replace(",", ".")) : NaN;
  // Un máximo calculado que no se puede mostrar no cae en el número guardado: sería uno viejo
  const limit = Number.isFinite(shownMax) ? shownMax : field.formula ? 0 : (max ?? 0);
  const invalid = () => actions.onError(field.id, es.sheets.errors.invalid);
  const way = field.config.display ?? "bar";
  const color = barColorVar(barColorOf(field));
  const bare =
    "rounded-wiki border border-transparent bg-transparent px-1 tabular-nums hover:border-wiki-border focus:border-wiki-focus";
  // Compacta: el nombre, el número y la barra; tocar el nombre abre sumar y restar
  const [open, setOpen] = useState(false);
  const [settings, setSettings] = useState(false);
  const toggle = () => {
    setOpen(!open);
    setSettings(false);
  };
  // Un espacio por nivel va en una sola fila: nombre, puestos y número
  const inRow =
    typeof field.config.level === "number" &&
    (way === "pips" || way === "boxes") &&
    limit <= MAX_PIPS;
  const pips = (way === "pips" || way === "boxes") && (
    <ResourcePips
      label={field.label}
      shape={way}
      current={current}
      limit={limit}
      color={color}
      disabled={!canEdit}
      onChange={(value) => actions.onChange(field.id, { current: value })}
    />
  );
  const name = (
    <>
      <ResourceIcon fieldKey={field.key} color={color} />
      <span className="truncate">{field.label}</span>
    </>
  );
  return (
    <div className="flex w-full flex-col gap-1.5">
      <div className={`flex items-center justify-between gap-2 ${inRow ? "flex-wrap" : ""}`}>
        {canEdit ? (
          <button
            type="button"
            aria-expanded={open}
            aria-label={es.sheets.resourceOpen(field.label)}
            onClick={toggle}
            className="hover:text-wiki-link flex min-w-0 items-center gap-1.5 text-sm font-semibold pointer-coarse:min-h-11"
          >
            {name}
            <CaretDownIcon
              size={12}
              aria-hidden
              className={`text-wiki-muted shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
            />
          </button>
        ) : (
          <span className="flex min-w-0 items-center gap-1.5 text-sm font-semibold">{name}</span>
        )}
        {inRow && <div className="min-w-0 flex-1">{pips}</div>}
        {canEdit ? (
          <span className="flex items-baseline gap-0.5 tabular-nums">
            <NumberBox
              label={field.label}
              value={current}
              disabled={false}
              onCommit={(value) => actions.onChange(field.id, { current: value })}
              onInvalid={invalid}
              className={`${bare} h-7 max-w-24 min-w-[2ch] text-right text-[19px] font-bold [field-sizing:content]`}
            />
            <span className="text-wiki-muted text-[13px] font-semibold">/</span>
            {display.kind === "locked" ? (
              <LockSimpleIcon size={12} aria-label={es.sheets.locked} />
            ) : field.formula ? (
              <span className="text-wiki-muted text-[13px] font-semibold">
                {display.kind === "value" ? numberText(limit) : "—"}
              </span>
            ) : (
              <NumberBox
                label={es.sheets.maxOf(field.label)}
                value={maxBreakdown ? maxBreakdown.base : max}
                disabled={false}
                onCommit={(value) => actions.onChange(field.id, { max: value })}
                onInvalid={invalid}
                className={`${bare} text-wiki-muted -mr-1 h-6 max-w-16 min-w-6 text-[13px] font-semibold [field-sizing:content]`}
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
            {tools}
          </span>
        ) : (
          <span className="flex items-center gap-1 text-xl font-bold tabular-nums">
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
      {way === "bar" && limit > 0 && (
        <div className="relative">
          <ResourceBar label={field.label} current={current ?? 0} limit={limit} color={color} />
          {/* Tocar la barra hace lo mismo que tocar el nombre, que es el que se alcanza con el teclado */}
          {canEdit && (
            <button
              type="button"
              tabIndex={-1}
              aria-hidden
              onClick={toggle}
              className="absolute inset-x-0 -inset-y-2 cursor-pointer"
            />
          )}
        </div>
      )}
      {(way === "pips" || way === "boxes") && limit > 0 && !inRow && pips}
      {canEdit && open && actions.onLook && (
        <DisplayPicker value={way} onChange={(display) => actions.onLook?.(field.id, display)} />
      )}
      {canEdit && open && (
        <ResourceDelta
          label={field.label}
          current={current}
          step={field.config.step ?? 1}
          layoutId={layoutId}
          fieldKey={field.key}
          onApply={(value) => actions.onChange(field.id, { current: value })}
          extra={
            canManage && (
              <button
                type="button"
                aria-expanded={settings}
                aria-label={es.sheets.bar.editNamed(field.label)}
                title={es.sheets.bar.editNamed(field.label)}
                onClick={() => setSettings(!settings)}
                className="text-wiki-muted hover:text-wiki-text hover:bg-wiki-hover aria-expanded:bg-wiki-selected rounded-wiki ml-auto grid size-[26px] place-items-center pointer-coarse:size-11"
              >
                <SlidersHorizontalIcon size={15} aria-hidden />
              </button>
            )
          }
        />
      )}
      {canManage && open && settings && (
        <BarSettings
          key={`${field.label}:${field.config.color ?? ""}:${way}:${max ?? ""}`}
          field={field}
          onClose={() => setSettings(false)}
          actions={actions}
        />
      )}
      {display.kind === "error" && <FieldError message={display.message} />}
    </div>
  );
}

/**
 * Las opciones se abren hacia la izquierda de su botón. En un campo de la primera columna quedaban
 * debajo de la navegación (o fuera de la pantalla, en el celular): se corren hasta entrar en la ficha.
 */
function keepInside(panel: Element | null) {
  if (!(panel instanceof HTMLElement)) return;
  panel.style.translate = "";
  const area = panel.closest("main")?.getBoundingClientRect().left ?? 0;
  const hidden = Math.max(area, 0) + 8 - panel.getBoundingClientRect().left;
  if (hidden > 0) panel.style.translate = `${Math.ceil(hidden)}px`;
}

/** Nombre, fórmula, ocultar y quitar: lo que no se toca durante la partida. */
export function FieldTools({
  field,
  isGm,
  canManage,
  actions,
  statusEffects,
  arrange = null,
}: {
  field: SheetField;
  isGm: boolean;
  canManage: boolean;
  actions: FieldActions;
  statusEffects: StatusEffectsProps | null;
  /** Al acomodar la ficha: subir, bajar, sacar de la vista, mover y cambiar el tipo. */
  arrange?: FieldArrange | null;
}) {
  const [label, setLabel] = useState(field.label);
  const [formula, setFormula] = useState(field.formula ?? "");
  const hasFormula = field.kind === "number" || field.kind === "resource";
  return (
    <details
      name="sheet-field-tools"
      className="relative"
      onToggle={(event) => {
        if (event.currentTarget.open) keepInside(event.currentTarget.lastElementChild);
      }}
    >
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
        {canManage && field.config.coin_value !== undefined && (
          <ColorDots
            value={field.config.color}
            onChange={(color) =>
              actions.onConfigure(field.id, field.label, { ...field.config, color })
            }
          />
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
        {arrange && <FieldArrangeTools field={field} arrange={arrange} />}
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
  layoutId = null,
  stacked = false,
  showTools = true,
  arrange = null,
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
  /** La ficha donde se recuerda lo de cada jugador (los atajos de un recurso). */
  layoutId?: string | null;
  /** En una tarjeta: el nombre arriba, chico, y el valor abajo, grande; «below», el nombre abajo (una moneda). */
  stacked?: boolean | "below";
  /** Los ajustes del campo (nombre, fórmula, ocultar) al acomodar la ficha; los de un dato propio, siempre. */
  showTools?: boolean;
  /** Los controles de acomodo (solo con «Editar»). */
  arrange?: FieldArrange | null;
}) {
  const invalid = () => actions.onError(field.id, es.sheets.errors.invalid);
  // El dueño cambia lo propio; lo del molde, solo el GM
  const canManage = canEdit && (isGm || field.origin === "player");
  // Los efectos de un estado también los suma el dueño, aunque el estado sea del molde
  const tools =
    canEdit &&
    (showTools
      ? canManage || isGm || statusEffects || arrange
      : canManage && field.origin === "player") ? (
      <FieldTools
        field={field}
        isGm={isGm}
        canManage={canManage}
        actions={actions}
        statusEffects={statusEffects}
        arrange={showTools ? arrange : null}
      />
    ) : null;

  let control;
  // En una tarjeta, el valor grande (lo que no lo tiene usa el control de siempre)
  let big: ReactNode = null;
  let roll: ReactNode = null;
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
      roll = rollFormula && !unit ? <RollButton label={field.label} formula={rollFormula} /> : null;
      if (stacked && display.kind !== "locked") {
        big = (
          <span className="flex items-baseline gap-1.5">
            {canEdit ? (
              <NumberBox
                label={field.label}
                value={shown}
                disabled={false}
                min={isCoin ? 0 : undefined}
                onCommit={(value) => actions.onChange(field.id, patch(value))}
                onInvalid={invalid}
                className={bigInput}
              />
            ) : (
              <span>{display.kind === "value" ? display.text : ""}</span>
            )}
            {breakdown && (
              <span className="text-wiki-success flex items-center gap-1 text-sm">
                → {effectNumberText(breakdown.result)}
                <EffectMark breakdown={breakdown} onOpen={onOpenBreakdown} />
              </span>
            )}
            {unit && <span className="text-wiki-muted text-xs font-normal">{unit}</span>}
            {canEdit && overridden && (
              <button
                type="button"
                onClick={() => actions.onChange(field.id, { override: null })}
                className="text-wiki-link shrink-0 text-xs font-normal hover:underline"
              >
                {es.sheets.removeOverride}
              </button>
            )}
          </span>
        );
      }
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
        <div className="flex flex-col gap-1">
          <ResourceControl
            field={field}
            display={display}
            canEdit={canEdit}
            actions={actions}
            maxBreakdown={maxBreakdown}
            onOpenBreakdown={onOpenBreakdown}
            tools={tools}
            layoutId={layoutId}
            canManage={canManage}
          />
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
      if (stacked) {
        big = canEdit ? (
          <TextBox
            label={field.label}
            value={text}
            disabled={false}
            multiline={false}
            onCommit={(value) => actions.onChange(field.id, { text: value })}
            className={`${bigInput} text-[17px]`}
          />
        ) : (
          <span className="text-[17px]">{text}</span>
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
          className="m-1.5"
          disabled={!canEdit}
          checked={field.value.checked === true}
          onChange={(event) => actions.onChange(field.id, { checked: event.target.checked })}
        />
      );
      break;
    case "status": {
      const on = field.value.on === true;
      return (
        <div className="inline-flex items-center gap-0.5">
          <button
            type="button"
            role="checkbox"
            aria-checked={on}
            aria-label={field.label}
            disabled={!canEdit}
            onClick={() => actions.onChange(field.id, { on: !on })}
            className={`h-7 rounded-full border px-2.5 text-xs font-bold pointer-coarse:h-11 pointer-coarse:px-3.5 ${
              on
                ? "bg-wiki-accent-tint border-wiki-accent/40 text-wiki-text"
                : "bg-wiki-control border-wiki-glass-line text-wiki-muted hover:text-wiki-text"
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

  if (stacked) {
    return (
      <div className={`flex ${stacked === "below" ? "flex-col-reverse" : "flex-col gap-1"}`}>
        <span
          className={`text-wiki-muted flex min-w-0 items-center gap-1 ${stacked === "below" ? "text-xs" : "text-[10.5px] font-bold tracking-[.06em] uppercase"}`}
        >
          <span
            title={stacked === "below" ? field.label : undefined}
            className={`min-w-0 ${stacked === "below" ? "truncate" : "break-words hyphens-auto"}`}
          >
            {field.label}
          </span>
          {field.isHidden && <EyeSlashIcon size={12} aria-label={es.sheets.hidden} />}
        </span>
        <div className="flex items-center gap-1">
          <div
            className={`min-w-0 flex-1 leading-tight font-bold ${stacked === "below" ? "text-lg" : "text-2xl"}`}
          >
            {big ?? control}
          </div>
          {roll}
          {tools}
        </div>
        {display.kind === "error" && <FieldError message={display.message} />}
        {error && <FieldError message={error} />}
      </div>
    );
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
