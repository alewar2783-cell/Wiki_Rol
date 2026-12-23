"use client";

import { TrashIcon } from "@/components/icons/trash";
import { XIcon } from "@/components/icons/x";
import { useEffect, useState } from "react";
import type { CombatAbility } from "@/engines/combat/ability";
import type { BasicAttackKind, Combatant, StatKey } from "@/engines/combat/types";
import { esCombat } from "@/i18n/combat";
import {
  addAbility,
  ATTACK_KINDS,
  formulaError,
  isStatEmpty,
  missingStats,
  parseWhole,
  PERSONALITIES,
  pruneAttacks,
  removeAbility,
  STAT_KEYS,
  toggleAbility,
  updateAbility,
  withPersonality,
} from "./setup-state";

const inputClass = "border-wiki-border bg-wiki-bg rounded-wiki w-full border px-2 py-1 text-sm";

/**
 * Un campo de número entero >= 0 que se puede vaciar mientras se escribe: guarda el texto aparte y solo sube el valor
 * cuando es un entero válido (o, si `nullable`, vacío = null). Al salir del campo vuelve a mostrar el valor real.
 */
function WholeInput({
  value,
  onValue,
  nullable = false,
  ...rest
}: {
  value: number | null;
  onValue: (next: number | null) => void;
  nullable?: boolean;
  className?: string;
  "aria-label"?: string;
}) {
  // Mientras se tipea se muestra el borrador; al salir del campo se vuelve a mostrar el valor real.
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? (value === null ? "" : String(value));
  return (
    <input
      type="number"
      min={0}
      {...rest}
      value={shown}
      onChange={(event) => {
        const next = event.target.value;
        setDraft(next);
        const parsed = parseWhole(next);
        if (parsed !== null) onValue(parsed);
        else if (nullable && next.trim() === "") onValue(null);
      }}
      onBlur={() => setDraft(null)}
    />
  );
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
  catalog = [],
}: {
  combatant: Combatant;
  onChange: (next: Combatant) => void;
  onClose: () => void;
  /** Los nombres de los demás combatientes del armado, para avisar si se repite uno. */
  otherNames?: string[];
  /** Las habilidades del catálogo con datos de combate, para sumarlas a esta copia. */
  catalog?: CombatAbility[];
}) {
  const [picked, setPicked] = useState("");
  const t = esCombat.editor;
  const labels = esCombat.log.statLabel;
  const patch = (changes: Partial<Combatant>) => onChange({ ...combatant, ...changes });
  const setStat = (key: StatKey, text: string) =>
    onChange(pruneAttacks({ ...combatant, stats: { ...combatant.stats, [key]: text } }));
  const toggleAttack = (kind: BasicAttackKind, on: boolean) =>
    patch({
      attacks: on
        ? [...combatant.attacks, kind]
        : combatant.attacks.filter((attack) => attack !== kind),
    });

  const available = catalog.filter((one) => !combatant.abilities.some((a) => a.id === one.id));
  const toAdd = available.find((one) => one.id === picked);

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
          <h2 className="font-display text-wiki-title text-lg font-bold">
            {t.title(combatant.name)}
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
              <WholeInput
                className={inputClass}
                value={combatant[key]}
                onValue={(next) => patch({ [key]: next ?? 0 })}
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
                    {esCombat.setup.noValueFor(labels[key])}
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

        <fieldset className="flex flex-col gap-2 text-sm">
          <legend className="mb-1 font-bold">{t.abilities}</legend>
          {combatant.abilities.length === 0 && (
            <p className="text-wiki-muted text-xs">{t.abilitiesNone}</p>
          )}
          {combatant.abilities.map((ability) => (
            <div
              key={ability.id}
              className="border-wiki-border rounded-wiki flex flex-wrap items-center gap-2 border px-2 py-1"
            >
              <label className="flex min-w-0 flex-1 items-center gap-2">
                <input
                  type="checkbox"
                  aria-label={t.abilityEnabled(ability.name)}
                  checked={ability.enabled}
                  onChange={() => onChange(toggleAbility(combatant, ability.id))}
                />
                <span className="truncate">{ability.name}</span>
              </label>
              <label className="flex items-center gap-1 text-xs">
                {t.abilityManaHint}
                <WholeInput
                  aria-label={t.abilityMana(ability.name)}
                  className={`${inputClass} w-16`}
                  value={ability.manaCost}
                  onValue={(next) =>
                    onChange(updateAbility(combatant, ability.id, { manaCost: next ?? 0 }))
                  }
                />
              </label>
              <label className="flex items-center gap-1 text-xs">
                {t.abilityUsesHint}
                <WholeInput
                  nullable
                  aria-label={t.abilityUses(ability.name)}
                  className={`${inputClass} w-16`}
                  value={ability.usesLeft}
                  onValue={(next) =>
                    onChange(updateAbility(combatant, ability.id, { usesLeft: next }))
                  }
                />
              </label>
              <button
                type="button"
                aria-label={t.abilityRemove(ability.name)}
                onClick={() => onChange(removeAbility(combatant, ability.id))}
                className="text-wiki-muted hover:text-wiki-text rounded-wiki p-1"
              >
                <TrashIcon size={14} aria-hidden />
              </button>
            </div>
          ))}
          {available.length === 0 ? (
            <p className="text-wiki-muted text-xs">{t.catalogEmpty}</p>
          ) : (
            <div className="flex items-end gap-2">
              <label className="flex min-w-0 flex-1 flex-col gap-1">
                {t.catalogLabel}
                <select
                  className={inputClass}
                  value={toAdd ? picked : ""}
                  onChange={(event) => setPicked(event.target.value)}
                >
                  <option value="">{t.catalogPlaceholder}</option>
                  {available.map((one) => (
                    <option key={one.id} value={one.id}>
                      {one.name}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                disabled={!toAdd}
                onClick={() => {
                  if (!toAdd) return;
                  onChange(addAbility(combatant, toAdd));
                  setPicked("");
                }}
                className="border-wiki-border rounded-wiki border px-3 py-1 text-sm hover:underline disabled:cursor-not-allowed disabled:opacity-50"
              >
                {t.catalogAdd}
              </button>
            </div>
          )}
        </fieldset>

        <label className="flex flex-col gap-1 text-sm">
          {t.personality}
          <select
            className={inputClass}
            value={combatant.personality}
            onChange={(event) => {
              const personality = PERSONALITIES.find((p) => p === event.target.value);
              if (personality) onChange(withPersonality(combatant, personality));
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
