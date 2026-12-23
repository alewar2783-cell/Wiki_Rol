"use client";

import { CaretRightIcon } from "@/components/icons/caret-right";
import { MinusIcon } from "@/components/icons/minus";
import { PlusIcon } from "@/components/icons/plus";
import { SparkleIcon } from "@/components/icons/sparkle";
import { TrashIcon } from "@/components/icons/trash";
import { XIcon } from "@/components/icons/x";
import type { ReactNode } from "react";
import { es } from "@/i18n/es";
import type { TempEffect } from "@/lib/sheets/effects";
import { FoldCard } from "../fold-card";
import { NumberBox } from "../sheet-field";
import { MAX_TEMP_ROUNDS, splitTemps } from "./temp-effects-model";

// La tarjeta «Efectos de estado» del HUD, como en el diseño aprobado: los estados puestos y los efectos
// temporales, juntos en pastillas; lo demás se abre con «Agregar» o tocando una pastilla. Solo muestra y
// avisa lo que se toca; guardar es de quien la usa (ActiveEffectsZone).

export type TempPatch = { roundsLeft?: number; isActive?: boolean };

const iconButton =
  "text-wiki-muted hover:text-wiki-text hover:bg-wiki-hover rounded-wiki grid size-7 shrink-0 place-items-center disabled:opacity-40 pointer-coarse:size-11";
export const effectChip =
  "inline-flex h-7 max-w-full items-center gap-1.5 rounded-full border px-2.5 text-xs font-bold pointer-coarse:h-11 pointer-coarse:px-3.5";
const row = "flex flex-wrap items-center gap-1.5";

/** Un efecto con nivel (Cansancio 2): el número se escribe en la pastilla y la X lo saca. */
export function LevelChip({
  label,
  level,
  onChange,
  onInvalid,
}: {
  label: string;
  level: number;
  /** Nulo si quien mira no puede cambiarlo. */
  onChange: ((level: number) => void) | null;
  onInvalid: () => void;
}) {
  const pill = "bg-wiki-bg/45 text-wiki-soft shrink-0 rounded-full px-1.5 text-[11px] tabular-nums";
  return (
    <span className={`${effectChip} bg-wiki-accent-tint border-wiki-accent/40 text-wiki-text`}>
      <span className="truncate">{label}</span>
      {onChange ? (
        <>
          <NumberBox
            label={label}
            value={level}
            disabled={false}
            min={0}
            onCommit={(value) => onChange(value ?? 0)}
            onInvalid={onInvalid}
            className={`${pill} min-w-[3ch] text-center [field-sizing:content]`}
          />
          <button
            type="button"
            aria-label={es.effects.active.remove(label)}
            onClick={() => onChange(0)}
            className="text-wiki-muted hover:text-wiki-text -mr-1 grid size-5 place-items-center pointer-coarse:size-11"
          >
            <XIcon size={12} aria-hidden />
          </button>
        </>
      ) : (
        <span className={pill}>{level}</span>
      )}
    </span>
  );
}

export function ActiveEffects({
  title = es.effects.active.title,
  statusesOn = [],
  statusesOff = [],
  onCount = statusesOn.length,
  notes = null,
  moreNotes = null,
  manage = null,
  headerActions = null,
  temps,
  canEdit,
  canTemps = canEdit,
  error,
  openTemp,
  onOpenTemp,
  picking,
  onPick,
  onUpdate,
  onRemove,
  onInvalid,
  lineEditor,
  addForm,
  folded = false,
  onToggle = () => {},
}: {
  title?: string;
  /** Las pastillas de los estados puestos. */
  statusesOn?: ReactNode[];
  /** Cuántos estados están puestos (al acomodar se ven también los que no). */
  onCount?: number;
  /** Las de los que se pueden poner: se ven con «Agregar». */
  statusesOff?: ReactNode[];
  /** Los otros campos del módulo que tienen algo (un número, «Otros efectos» escrito). */
  notes?: ReactNode;
  /** Los que están vacíos: se escriben desde «Agregar». */
  moreNotes?: ReactNode;
  /** Agregar un campo al módulo (al acomodar la ficha). */
  manage?: ReactNode;
  headerActions?: ReactNode;
  temps: readonly TempEffect[];
  /** Solo quien juega la ficha (o el GM) toca los efectos; los demás los leen. */
  canEdit: boolean;
  /** Quien mira recibe los temporales de esta ficha y puede crearlos. */
  canTemps?: boolean;
  error: string | null;
  /** El temporal que se está cambiando. */
  openTemp: string | null;
  onOpenTemp: (id: string | null) => void;
  /** «Agregar» está abierto. */
  picking: boolean;
  onPick: (open: boolean) => void;
  onUpdate: (id: string, patch: TempPatch) => void;
  onRemove: (id: string) => void;
  /** Lo escrito en las rondas no era un número entero entre 0 y 9.999. */
  onInvalid?: () => void;
  /** Los renglones de un temporal (editables). */
  lineEditor: (temp: TempEffect) => ReactNode;
  /** El formulario de un temporal nuevo. */
  addForm: ReactNode;
  folded?: boolean;
  onToggle?: () => void;
}) {
  const t = es.effects.active;
  const { running, finished } = splitTemps(temps);
  const editing = canEdit ? running.find((temp) => temp.id === openTemp) : undefined;
  const count = onCount + running.length;

  const setRounds = (temp: TempEffect, value: number | null) => {
    // Entero de 0 a 9.999; en un efecto que terminó, ponerle rondas lo vuelve a prender
    if (value === null || !Number.isInteger(value) || value < 0 || value > MAX_TEMP_ROUNDS) {
      onInvalid?.();
      return;
    }
    onUpdate(temp.id, {
      roundsLeft: value,
      ...(value === 0 ? { isActive: false } : temp.isActive ? {} : { isActive: true }),
    });
  };
  const roundsBox = (temp: TempEffect) => (
    <NumberBox
      label={t.roundsOf(temp.name)}
      value={temp.roundsLeft ?? 0}
      disabled={false}
      min={0}
      onCommit={(value) => setRounds(temp, value)}
      onInvalid={() => onInvalid?.()}
    />
  );
  const remove = (temp: TempEffect) => (
    <button
      type="button"
      aria-label={t.remove(temp.name)}
      title={t.remove(temp.name)}
      onClick={() => onRemove(temp.id)}
      className={iconButton}
    >
      <TrashIcon size={14} aria-hidden />
    </button>
  );

  const tempChip = (temp: TempEffect) => {
    const rest = temp.durationKind === "rest";
    const left = rest ? t.untilRest : t.rounds(temp.roundsLeft ?? 0);
    const body = (
      <>
        <span className="truncate">{temp.name}</span>
        <span
          aria-hidden
          title={left}
          className="bg-wiki-bg/45 text-wiki-soft shrink-0 rounded-full px-1.5 text-[11px] tabular-nums"
        >
          {rest ? t.restShort : t.roundsShort(temp.roundsLeft ?? 0)}
        </span>
      </>
    );
    const look = `${effectChip} bg-wiki-accent-tint border-wiki-accent/40 text-wiki-text`;
    return canEdit ? (
      <button
        key={temp.id}
        type="button"
        aria-expanded={editing?.id === temp.id}
        aria-label={t.change(temp.name, left)}
        onClick={() => onOpenTemp(editing?.id === temp.id ? null : temp.id)}
        className={`${look} hover:border-wiki-focus aria-expanded:border-wiki-focus`}
      >
        {body}
      </button>
    ) : (
      <span key={temp.id} className={look}>
        {body}
        <span className="sr-only">{left}</span>
      </span>
    );
  };

  return (
    <FoldCard
      title={title}
      icon={<SparkleIcon size={16} aria-hidden />}
      count={count > 0 ? count : undefined}
      folded={folded}
      onToggle={onToggle}
      actions={headerActions}
    >
      <div className={row}>
        {statusesOn}
        {running.map(tempChip)}
        {statusesOn.length + running.length === 0 && (
          <span className="text-wiki-muted text-[13.5px]">{es.sheets.statuses.none}</span>
        )}
        {canEdit && (
          <button
            type="button"
            aria-expanded={picking}
            onClick={() => onPick(!picking)}
            className={`${effectChip} border-wiki-glass-line-strong text-wiki-muted hover:text-wiki-text hover:border-wiki-focus border-dashed`}
          >
            <PlusIcon size={13} aria-hidden />
            {es.sheets.statuses.add}
          </button>
        )}
      </div>

      {editing && (
        <div
          role="group"
          aria-label={t.editing(editing.name)}
          className="border-wiki-glass-line bg-wiki-bg/35 flex flex-col gap-2 rounded-[10px] border p-2.5"
        >
          <span className="text-[13px] font-bold break-words">{editing.name}</span>
          <div className="flex items-center gap-1">
            <span className="text-wiki-muted mr-auto text-xs">{t.form.duration}</span>
            {editing.durationKind === "rest" ? (
              <span className="text-wiki-muted text-xs">{t.untilRest}</span>
            ) : (
              <>
                <button
                  type="button"
                  aria-label={t.less(editing.name)}
                  disabled={(editing.roundsLeft ?? 0) <= 0}
                  onClick={() => setRounds(editing, (editing.roundsLeft ?? 0) - 1)}
                  className={iconButton}
                >
                  <MinusIcon size={14} aria-hidden />
                </button>
                {roundsBox(editing)}
                <button
                  type="button"
                  aria-label={t.more(editing.name)}
                  disabled={(editing.roundsLeft ?? 0) >= MAX_TEMP_ROUNDS}
                  onClick={() => setRounds(editing, (editing.roundsLeft ?? 0) + 1)}
                  className={iconButton}
                >
                  <PlusIcon size={14} aria-hidden />
                </button>
                <span className="text-wiki-muted text-xs">{t.form.rounds.toLowerCase()}</span>
              </>
            )}
          </div>
          {lineEditor(editing)}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-label={t.turnOff(editing.name)}
              onClick={() => onUpdate(editing.id, { isActive: false })}
              className="btn btn-sm"
            >
              {t.turnOffLabel}
            </button>
            {remove(editing)}
            <button
              type="button"
              onClick={() => onOpenTemp(null)}
              className="btn btn-sm btn-quiet ml-auto"
            >
              {t.done}
            </button>
          </div>
        </div>
      )}

      {canEdit && picking && (
        <div
          role="group"
          aria-label={es.sheets.statuses.pick}
          className="border-wiki-glass-line bg-wiki-bg/35 flex flex-col gap-2.5 rounded-[10px] border p-2.5"
        >
          {statusesOff.length > 0 && <div className={row}>{statusesOff}</div>}
          {canTemps && addForm}
          {moreNotes}
        </div>
      )}

      {notes}

      {error && (
        <p role="alert" className="text-wiki-danger text-xs">
          {error}
        </p>
      )}

      {finished.length > 0 && (
        <details className="group text-sm">
          <summary className="text-wiki-muted hover:text-wiki-text flex cursor-pointer list-none items-center gap-1 text-xs font-semibold pointer-coarse:min-h-11">
            <CaretRightIcon size={12} aria-hidden className="group-open:rotate-90" />
            {t.finished} <span className="tabular-nums">{finished.length}</span>
          </summary>
          <ul className="flex flex-col gap-0.5 pt-1">
            {finished.map((temp) => (
              <li key={temp.id} className="text-wiki-muted flex items-center gap-2">
                <span className="mr-auto min-w-0 break-words">{temp.name}</span>
                {temp.durationKind === "rest" ? (
                  <span className="text-xs">{t.untilRest}</span>
                ) : canEdit ? (
                  roundsBox(temp)
                ) : (
                  <span className="text-xs">{t.rounds(temp.roundsLeft ?? 0)}</span>
                )}
                {canEdit && temp.durationKind === "rest" && (
                  <button
                    type="button"
                    aria-label={t.reactivate(temp.name)}
                    onClick={() => onUpdate(temp.id, { isActive: true })}
                    className="text-wiki-link text-xs hover:underline"
                  >
                    {t.reactivateLabel}
                  </button>
                )}
                {canEdit && remove(temp)}
              </li>
            ))}
          </ul>
        </details>
      )}
      {manage}
    </FoldCard>
  );
}
