"use client";

import { TrashIcon } from "@/components/icons/trash";
import type { ReactNode } from "react";
import { es } from "@/i18n/es";
import type { TempEffect } from "@/lib/sheets/effects";
import { MagicWandIcon } from "@/components/icons/magic-wand";
import { FoldCard } from "../fold-card";
import { NumberBox } from "../sheet-field";
import { MAX_TEMP_ROUNDS, splitTemps } from "./temp-effects-model";

// La zona «Efectos activos» del HUD: los temporales de la ficha, con sus rondas. Solo muestra y
// avisa lo que se toca; guardar es de quien lo usa (ActiveEffectsZone).

export type TempPatch = { roundsLeft?: number; isActive?: boolean };

const button = "btn btn-sm";
const iconButton =
  "text-wiki-muted hover:text-wiki-text hover:bg-wiki-hover rounded-wiki p-1 disabled:opacity-40";

export function ActiveEffects({
  temps,
  canEdit,
  notice,
  error,
  onAdvance,
  onRest,
  onUpdate,
  onRemove,
  onInvalid,
  lineEditor,
  addForm,
  folded = false,
  onToggle = () => {},
}: {
  temps: readonly TempEffect[];
  /** Solo quien juega la ficha (o el GM) toca los temporales; los demás los leen. */
  canEdit: boolean;
  /** Lo que terminó al pasar la ronda: un aviso breve. */
  notice: string | null;
  error: string | null;
  onAdvance: () => void;
  onRest: () => void;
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

  const rounds = (temp: TempEffect, finishedRow: boolean) => {
    if (temp.durationKind === "rest") {
      return <span className="text-wiki-muted text-xs">{t.untilRest}</span>;
    }
    const left = temp.roundsLeft ?? 0;
    if (!canEdit) return <span className="text-wiki-muted text-xs">{t.rounds(left)}</span>;
    return (
      <NumberBox
        label={t.roundsOf(temp.name)}
        value={left}
        disabled={false}
        min={0}
        onCommit={(value) => {
          // Entero de 0 a 9.999; en un efecto que terminó, ponerle rondas lo vuelve a prender
          if (value === null || !Number.isInteger(value) || value > MAX_TEMP_ROUNDS) {
            onInvalid?.();
            return;
          }
          onUpdate(temp.id, {
            roundsLeft: value,
            ...(value === 0 ? { isActive: false } : finishedRow ? { isActive: true } : {}),
          });
        }}
        onInvalid={() => onInvalid?.()}
      />
    );
  };

  const remove = (temp: TempEffect) =>
    canEdit && (
      <button
        type="button"
        aria-label={t.remove(temp.name)}
        onClick={() => onRemove(temp.id)}
        className={iconButton}
      >
        <TrashIcon size={14} aria-hidden />
      </button>
    );

  return (
    <FoldCard
      title={t.title}
      icon={<MagicWandIcon size={16} aria-hidden />}
      count={running.length > 0 ? running.length : undefined}
      folded={folded}
      onToggle={onToggle}
    >
      {running.length === 0 ? (
        <p className="text-wiki-muted text-[13.5px]">{t.none}</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {running.map((temp) => (
            <li key={temp.id} className="flex flex-col gap-0.5 text-sm">
              <span className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{temp.name}</span>
                {rounds(temp, false)}
                {canEdit && (
                  <button
                    type="button"
                    aria-label={t.turnOff(temp.name)}
                    onClick={() => onUpdate(temp.id, { isActive: false })}
                    className="text-wiki-muted text-xs hover:underline"
                  >
                    {t.turnOffLabel}
                  </button>
                )}
                {remove(temp)}
              </span>
              {canEdit && lineEditor(temp)}
            </li>
          ))}
        </ul>
      )}
      {canEdit && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button type="button" onClick={onAdvance} className={button}>
            {t.advance}
          </button>
          <button type="button" onClick={onRest} className={button}>
            {t.rest}
          </button>
        </div>
      )}
      {notice && (
        <p role="status" className="text-wiki-muted text-xs">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="text-wiki-danger text-xs">
          {error}
        </p>
      )}
      {canEdit && addForm}
      {finished.length > 0 && (
        <div className="flex flex-col gap-0.5">
          <h4 className="text-wiki-muted text-xs font-semibold">{t.finished}</h4>
          <ul className="flex flex-col gap-0.5">
            {finished.map((temp) => (
              <li
                key={temp.id}
                className="text-wiki-muted flex flex-wrap items-center gap-2 text-sm"
              >
                <span>{temp.name}</span>
                {rounds(temp, true)}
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
                {remove(temp)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </FoldCard>
  );
}
