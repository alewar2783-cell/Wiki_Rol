"use client";

import { PlusIcon } from "@/components/icons/plus";
import { XIcon } from "@/components/icons/x";
import { type ReactNode, useState, useTransition } from "react";
import type { AbilityCombat } from "@/engines/combat/ability";
import { es } from "@/i18n/es";
import { parseAbilityCombat } from "@/lib/combat/ability-schema";
import type { AbilityOutcome } from "@/server/actions/abilities";
import {
  type CombatDraft,
  emptyMod,
  emptyOption,
  emptyRoll,
  fromDraft,
  LIMITS,
  type ModDraft,
  type OptionDraft,
  type RollDraft,
  toDraft,
} from "./combat-form-state";

// El formulario «En combate» de una habilidad: solo en mundos con sistema Rolleandou. Va plegado, se
// edita en un borrador y se guarda con su propio botón (no a cada tecla).

const control = "border-wiki-border bg-wiki-bg rounded-wiki min-w-0 border px-1.5 py-0.5 text-sm";
const link = "text-wiki-link flex items-center gap-1 text-xs hover:underline";
const iconButton = "text-wiki-muted hover:text-wiki-text hover:bg-wiki-hover rounded-wiki p-[5px]";

const replace = <T,>(list: T[], index: number, item: T) =>
  list.map((other, at) => (at === index ? item : other));
const remove = <T,>(list: T[], index: number) => list.filter((_, at) => at !== index);

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="text-wiki-muted flex min-w-0 flex-col gap-0.5 text-xs">
      <span>{label}</span>
      {children}
      {hint && <span className="text-[11px]">{hint}</span>}
    </label>
  );
}

function Select<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: Partial<Record<T, string>>;
  onChange: (value: T) => void;
}) {
  return (
    <Field label={label}>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value as T)}
        className={control}
      >
        {(Object.keys(options) as T[]).map((key) => (
          <option key={key} value={key}>
            {options[key]}
          </option>
        ))}
      </select>
    </Field>
  );
}

function ModsEditor({
  mods,
  onChange,
}: {
  mods: ModDraft[];
  onChange: (mods: ModDraft[]) => void;
}) {
  const t = es.abilities.combatForm;
  return (
    <div className="flex flex-col gap-2">
      {mods.length === 0 && <p className="text-wiki-muted text-xs">{t.noModifiers}</p>}
      {mods.map((mod, index) => {
        const set = (patch: Partial<ModDraft>) =>
          onChange(replace(mods, index, { ...mod, ...patch }));
        return (
          <div
            key={index}
            className="border-wiki-border rounded-wiki grid grid-cols-2 items-end gap-2 border p-2 pane-sm:grid-cols-3"
          >
            <Select
              label={t.stat}
              value={mod.stat}
              options={t.stats}
              onChange={(stat) => set({ stat })}
            />
            <Select label={t.op} value={mod.op} options={t.ops} onChange={(op) => set({ op })} />
            <Field label={t.value}>
              <input
                value={mod.value}
                maxLength={200}
                onChange={(event) => set({ value: event.target.value })}
                className={control}
              />
            </Field>
            <Select
              label={t.appliesTo}
              value={mod.appliesTo}
              options={t.appliesToOptions}
              onChange={(appliesTo) => set({ appliesTo })}
            />
            <Field label={t.turns} hint={t.turnsHint}>
              <input
                inputMode="numeric"
                value={mod.turns}
                onChange={(event) => set({ turns: event.target.value })}
                className={control}
              />
            </Field>
            <button
              type="button"
              aria-label={t.removeModifier}
              onClick={() => onChange(remove(mods, index))}
              className={`${iconButton} justify-self-end`}
            >
              <XIcon size={14} aria-hidden />
            </button>
          </div>
        );
      })}
      {mods.length < LIMITS.modifiers && (
        <button type="button" onClick={() => onChange([...mods, emptyMod()])} className={link}>
          <PlusIcon size={12} aria-hidden /> {t.addModifier}
        </button>
      )}
    </div>
  );
}

function OptionEditor({
  option,
  nested,
  onChange,
  onRemove,
  canRemove,
}: {
  option: OptionDraft;
  /** Una opción de segundo nivel no lleva más «y además». */
  nested: boolean;
  onChange: (option: OptionDraft) => void;
  onRemove: () => void;
  canRemove: boolean;
}) {
  const t = es.abilities.combatForm;
  const set = (patch: Partial<OptionDraft>) => onChange({ ...option, ...patch });
  return (
    <div className="border-wiki-border rounded-wiki flex flex-col gap-2 border p-2">
      <div className="grid grid-cols-1 items-end gap-2 pane-sm:grid-cols-2">
        <Field label={t.optionLabel}>
          <input
            value={option.label}
            maxLength={40}
            onChange={(event) => set({ label: event.target.value })}
            className={control}
          />
        </Field>
        <Field label={t.bleed} hint={t.bleedHint}>
          <input
            value={option.damagePerTurn}
            maxLength={200}
            onChange={(event) => set({ damagePerTurn: event.target.value })}
            className={control}
          />
        </Field>
      </div>
      <ModsEditor mods={option.modifiers} onChange={(modifiers) => set({ modifiers })} />
      {!nested && (
        <RollsEditor
          rolls={option.then}
          nested
          title={t.thenTitle}
          addLabel={t.addThen}
          onChange={(then) => set({ then })}
        />
      )}
      {canRemove && (
        <button type="button" onClick={onRemove} className={`${link} self-end`}>
          <XIcon size={12} aria-hidden /> {t.removeOption}
        </button>
      )}
    </div>
  );
}

function RollsEditor({
  rolls,
  nested,
  title,
  addLabel,
  onChange,
}: {
  rolls: RollDraft[];
  nested: boolean;
  title: string;
  addLabel: string;
  onChange: (rolls: RollDraft[]) => void;
}) {
  const t = es.abilities.combatForm;
  return (
    <div className="flex flex-col gap-2">
      <h4 className="text-wiki-muted text-xs font-semibold">{title}</h4>
      {rolls.length === 0 && !nested && <p className="text-wiki-muted text-xs">{t.noRolls}</p>}
      {rolls.map((roll, index) => {
        const set = (patch: Partial<RollDraft>) =>
          onChange(replace(rolls, index, { ...roll, ...patch }));
        return (
          <div
            key={index}
            className="border-wiki-border rounded-wiki flex flex-col gap-2 border-l-2 pl-2"
          >
            <div className="grid grid-cols-2 items-end gap-2 pane-sm:grid-cols-3">
              <Field label={t.chance}>
                <input
                  inputMode="numeric"
                  value={roll.chance}
                  onChange={(event) => set({ chance: event.target.value })}
                  className={control}
                />
              </Field>
              <Select
                label={t.pick}
                value={roll.pick}
                options={t.picks}
                onChange={(pick) => set({ pick })}
              />
              <button
                type="button"
                aria-label={t.removeRoll}
                onClick={() => onChange(remove(rolls, index))}
                className={`${iconButton} justify-self-end`}
              >
                <XIcon size={14} aria-hidden />
              </button>
            </div>
            {roll.options.map((option, at) => (
              <OptionEditor
                key={at}
                option={option}
                nested={nested}
                canRemove={roll.options.length > 1}
                onChange={(next) => set({ options: replace(roll.options, at, next) })}
                onRemove={() => set({ options: remove(roll.options, at) })}
              />
            ))}
            {roll.options.length < LIMITS.options && (
              <button
                type="button"
                onClick={() => set({ options: [...roll.options, emptyOption()] })}
                className={link}
              >
                <PlusIcon size={12} aria-hidden /> {t.addOption}
              </button>
            )}
          </div>
        );
      })}
      {rolls.length < LIMITS.rolls && (
        <button type="button" onClick={() => onChange([...rolls, emptyRoll()])} className={link}>
          <PlusIcon size={12} aria-hidden /> {addLabel}
        </button>
      )}
    </div>
  );
}

export function CombatForm({
  value,
  canEdit,
  onSave,
}: {
  /** Lo guardado, sin validar: nulo = no hace nada en combate. */
  value: unknown;
  canEdit: boolean;
  onSave: (combat: AbilityCombat | null) => Promise<AbilityOutcome>;
}) {
  const t = es.abilities.combatForm;
  const parsed = value === null || value === undefined ? null : parseAbilityCombat(value);
  const unreadable = value !== null && value !== undefined && parsed === null;
  const [draft, setDraft] = useState<CombatDraft>(() => toDraft(parsed));
  const [errors, setErrors] = useState<string[]>([]);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, startTransition] = useTransition();

  if (!canEdit) {
    return parsed ? <p className="text-wiki-muted text-xs">{t.readOnlyOn}</p> : null;
  }

  const set = (patch: Partial<CombatDraft>) => {
    setStatus(null);
    setDraft((current) => ({ ...current, ...patch }));
  };
  const save = () => {
    const result = fromDraft(draft);
    if (!result.ok) {
      setErrors(result.errors);
      setStatus(null);
      return;
    }
    setErrors([]);
    setStatus(null);
    startTransition(async () => {
      const outcome = await onSave(result.combat);
      setStatus(outcome.ok ? { ok: true, text: t.saved } : { ok: false, text: outcome.error });
    });
  };

  return (
    <details className="border-wiki-border rounded-wiki border">
      <summary className="cursor-pointer px-2 py-1 text-sm font-medium">{t.title}</summary>
      <div className="flex flex-col gap-3 p-2">
        {unreadable && (
          <p role="alert" className="text-wiki-danger text-xs">
            {t.invalidStored}
          </p>
        )}
        <label className="flex items-center gap-1 text-sm">
          <input
            type="checkbox"
            checked={draft.enabled}
            onChange={(event) => set({ enabled: event.target.checked })}
          />
          {t.enabled}
        </label>
        {draft.enabled && (
          <>
            <div className="grid grid-cols-1 gap-2 pane-sm:grid-cols-2">
              <Select
                label={t.type}
                value={draft.type}
                options={t.types}
                onChange={(type) =>
                  set({
                    type,
                    target:
                      type === "attack"
                        ? "enemy"
                        : draft.target === "enemy"
                          ? "ally"
                          : draft.target,
                  })
                }
              />
              <Select
                label={t.target}
                value={draft.target}
                options={
                  draft.type === "attack"
                    ? { enemy: t.targets.enemy }
                    : { self: t.targets.self, ally: t.targets.ally }
                }
                onChange={(target) => set({ target })}
              />
              {draft.type === "attack" && (
                <>
                  <Select
                    label={t.attack}
                    value={draft.attack}
                    options={t.attacks}
                    onChange={(attack) => set({ attack })}
                  />
                  <Field label={t.damageMult}>
                    <input
                      value={draft.damageMult}
                      maxLength={200}
                      onChange={(event) => set({ damageMult: event.target.value })}
                      className={control}
                    />
                  </Field>
                  <Field label={t.critBonus}>
                    <input
                      inputMode="numeric"
                      value={draft.critBonus}
                      onChange={(event) => set({ critBonus: event.target.value })}
                      className={control}
                    />
                  </Field>
                </>
              )}
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <label className="flex items-center gap-1 text-sm">
                <input
                  type="checkbox"
                  checked={draft.concentration}
                  onChange={(event) => set({ concentration: event.target.checked })}
                />
                {t.concentration}
              </label>
              {draft.concentration && (
                <Field label={t.concentrationChance}>
                  <input
                    inputMode="numeric"
                    value={draft.concentrationChance}
                    onChange={(event) => set({ concentrationChance: event.target.value })}
                    className={`${control} w-24`}
                  />
                </Field>
              )}
            </div>
            {draft.type === "buff" ? (
              <section className="flex flex-col gap-1">
                <h4 className="text-wiki-muted text-xs font-semibold">{t.modifiers}</h4>
                <ModsEditor mods={draft.modifiers} onChange={(modifiers) => set({ modifiers })} />
              </section>
            ) : (
              <RollsEditor
                rolls={draft.onHit}
                nested={false}
                title={t.onHit}
                addLabel={t.addRoll}
                onChange={(onHit) => set({ onHit })}
              />
            )}
          </>
        )}
        {errors.length > 0 && (
          <ul role="alert" className="text-wiki-danger list-disc pl-4 text-xs">
            {errors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={save}
            className="bg-wiki-accent text-wiki-bg rounded-wiki px-3 py-1 text-sm font-semibold disabled:opacity-50"
          >
            {busy ? t.saving : t.save}
          </button>
          {status && (
            <p
              role={status.ok ? "status" : "alert"}
              className={`text-xs ${status.ok ? "text-wiki-muted" : "text-wiki-danger"}`}
            >
              {status.text}
            </p>
          )}
        </div>
      </div>
    </details>
  );
}
