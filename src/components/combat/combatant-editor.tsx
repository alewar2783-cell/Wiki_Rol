"use client";

import { X } from "lucide-react";
import { useEffect } from "react";
import type { BasicAttackKind, Combatant, StatKey } from "@/engines/combat/types";
import { es } from "@/i18n/es";
import {
  ATTACK_KINDS,
  formulaError,
  isStatEmpty,
  missingStats,
  PERSONALITIES,
  pruneAttacks,
  STAT_KEYS,
  withPersonality,
} from "./setup-state";

const inputClass = "border-wiki-border bg-wiki-bg rounded-wiki w-full border px-2 py-1 text-sm";

/** Un número entero del campo; un campo vacío o roto queda en 0 (nunca NaN en la simulación). */
function wholeNumber(text: string): number {
  const value = Math.trunc(Number(text));
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/**
 * «¿Y si…?»: edita la copia del combatiente que está en el armado (la ficha no se toca).
 * Cada cambio sube enseguida por `onChange`; los errores de fórmula salen del propio motor.
 */
export function CombatantEditor({
  combatant,
  onChange,
  onClose,
  otherNames = [],
}: {
  combatant: Combatant;
  onChange: (next: Combatant) => void;
  onClose: () => void;
  /** Los nombres de los demás combatientes del armado, para avisar si se repite uno. */
  otherNames?: string[];
}) {
  const t = es.combat.editor;
  const labels = es.combat.log.statLabel;
  const patch = (changes: Partial<Combatant>) => onChange({ ...combatant, ...changes });
  const setStat = (key: StatKey, text: string) =>
    onChange(pruneAttacks({ ...combatant, stats: { ...combatant.stats, [key]: text } }));
  const toggleAttack = (kind: BasicAttackKind, on: boolean) =>
    patch({
      attacks: on
        ? [...combatant.attacks, kind]
        : combatant.attacks.filter((attack) => attack !== kind),
    });

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.title(combatant.name)}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 md:items-center md:px-2"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="border-wiki-border bg-wiki-canvas rounded-t-wiki md:rounded-wiki flex max-h-[90vh] w-full max-w-lg flex-col gap-4 overflow-y-auto border p-4 shadow-2xl">
        <header className="flex items-center justify-between gap-2">
          <h2 className="font-display text-wiki-accent text-lg font-bold">
            {t.title(combatant.name)}
          </h2>
          <button
            type="button"
            aria-label={t.close}
            onClick={onClose}
            className="text-wiki-muted hover:text-wiki-text hover:bg-wiki-hover rounded-wiki p-1"
          >
            <X size={18} aria-hidden />
          </button>
        </header>
        <p className="text-wiki-muted text-xs">{t.note}</p>

        <label className="flex flex-col gap-1 text-sm">
          {t.name}
          <input
            className={inputClass}
            value={combatant.name}
            maxLength={60}
            onChange={(event) => patch({ name: event.target.value })}
          />
        </label>

        {otherNames.includes(combatant.name.trim()) && (
          <p role="status" className="text-wiki-danger -mt-2 text-xs">
            {t.duplicateName}
          </p>
        )}

        <div className="grid grid-cols-2 gap-3 text-sm">
          {(
            [
              ["hp", t.hp],
              ["hpMax", t.hpMax],
              ["mana", t.mana],
              ["manaMax", t.manaMax],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex flex-col gap-1">
              {label}
              <input
                type="number"
                min={0}
                className={inputClass}
                value={combatant[key]}
                onChange={(event) => patch({ [key]: wholeNumber(event.target.value) })}
              />
            </label>
          ))}
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-bold">{t.dice}</legend>
          {STAT_KEYS.map((key) => {
            const text = combatant.stats[key];
            const empty = isStatEmpty(text);
            const error = empty ? null : formulaError(text);
            return (
              <div key={key} className="flex flex-col gap-1 text-sm">
                <label className="flex items-center gap-2">
                  <span className="w-32 shrink-0">{labels[key]}</span>
                  <input
                    className={inputClass}
                    value={text}
                    aria-invalid={error !== null}
                    onChange={(event) => setStat(key, event.target.value)}
                  />
                </label>
                {empty && (
                  <p className="text-wiki-muted text-xs">
                    {es.combat.setup.noValueFor(labels[key])}
                  </p>
                )}
                {error && (
                  <p role="alert" className="text-wiki-danger text-xs">
                    {error}
                  </p>
                )}
              </div>
            );
          })}
        </fieldset>

        <fieldset className="flex flex-col gap-1 text-sm">
          <legend className="mb-1 font-bold">{t.attacks}</legend>
          {ATTACK_KINDS.map((kind) => {
            const missing = missingStats(kind, combatant.stats);
            const blocked = missing.length > 0;
            return (
              <div key={kind}>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    disabled={blocked}
                    checked={!blocked && combatant.attacks.includes(kind)}
                    onChange={(event) => toggleAttack(kind, event.target.checked)}
                  />
                  {t.attackLabel[kind]}
                </label>
                {blocked && (
                  <p className="text-wiki-muted pl-6 text-xs">
                    {t.attackMissing(missing.map((key) => labels[key]).join(", "))}
                  </p>
                )}
              </div>
            );
          })}
        </fieldset>

        <label className="flex flex-col gap-1 text-sm">
          {t.personality}
          <select
            className={inputClass}
            value={combatant.personality}
            onChange={(event) => {
              const picked = PERSONALITIES.find((p) => p === event.target.value);
              if (picked) onChange(withPersonality(combatant, picked));
            }}
          >
            {PERSONALITIES.map((p) => (
              <option key={p} value={p}>
                {t.personalityLabel[p]}
              </option>
            ))}
          </select>
        </label>

        <div className="flex flex-col gap-1 text-sm">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={combatant.farOrReady}
              onChange={(event) => patch({ farOrReady: event.target.checked })}
            />
            {t.farOrReady}
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={combatant.canSurrender}
              disabled={combatant.personality === "berserker"}
              onChange={(event) => patch({ canSurrender: event.target.checked })}
            />
            {t.canSurrender}
          </label>
          {combatant.personality === "berserker" && (
            <p className="text-wiki-muted pl-6 text-xs">{t.berserkerNoSurrender}</p>
          )}
        </div>
      </div>
    </div>
  );
}
