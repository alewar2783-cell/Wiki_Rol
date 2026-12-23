"use client";

import { PencilSimpleIcon } from "@/components/icons/pencil-simple";
import { PlusIcon } from "@/components/icons/plus";
import { TrashIcon } from "@/components/icons/trash";
import { XIcon } from "@/components/icons/x";
import { useState } from "react";
import { MAX_COMBATANTS, MAX_SIDES, validateFight } from "@/engines/combat/rolleandou/fight";
import type { Combatant } from "@/engines/combat/types";
import { esCombat } from "@/i18n/combat";
import type { RosterEntry } from "@/server/queries/combat";
import { QuickEnemyForm } from "./quick-enemy-form";
import {
  blankNameProblem,
  canAddSide,
  type CombatantTemplate,
  countCombatants,
  flattenSetup,
  cannotHurt,
  isStatEmpty,
  isStatZero,
  startsDown,
  type SetupSide,
  type SetupState,
  STAT_KEYS,
} from "./setup-state";

export type RunMode = "single" | "step";

const inputClass = "border-wiki-border bg-wiki-bg rounded-wiki border px-2 py-1 text-sm";
const buttonClass =
  "border-wiki-border rounded-wiki border px-3 py-1 text-sm hover:underline disabled:cursor-not-allowed disabled:opacity-50";

type SetupViewProps = {
  state: SetupState;
  roster: RosterEntry[];
  /** Hay una ficha cargándose: bloquea «Agregar». */
  busy: boolean;
  /** El último error al cargar una ficha. */
  error: string | null;
  /** Avisos de la última carga de fichas (habilidades que no se usan, costos ignorados). */
  warnings?: string[];
  onAddSide: () => void;
  onRemoveSide: (sideId: string) => void;
  onRenameSide: (sideId: string, name: string) => void;
  onAddFromRoster: (sideId: string, sheetId: string, count: number) => void;
  onAddQuick: (sideId: string, template: CombatantTemplate) => void;
  onRemoveCombatant: (combatantId: string) => void;
  onEdit: (combatantId: string) => void;
  onRun: (mode: RunMode, combatants: Combatant[]) => void;
};

/** Armar la pelea: bandos, combatientes y los botones para correrla. No toca la red: todo llega por props. */
export function SetupView(props: SetupViewProps) {
  const t = esCombat.setup;
  const { state } = props;
  const total = countCombatants(state);
  const combatants = flattenSetup(state);
  // El motor dice si la pelea vale (mínimo dos bandos con gente, topes); su mensaje explica el botón apagado
  const problem = blankNameProblem(state) ?? validateFight(combatants);

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm">{t.count(total, MAX_COMBATANTS)}</p>

      <div className="grid grid-cols-[repeat(auto-fill,minmax(18rem,1fr))] items-stretch gap-4">
        {state.sides.map((side) => (
          <SideColumn
            key={side.id}
            side={side}
            canRemove={state.sides.length > 1}
            atLimit={total >= MAX_COMBATANTS}
            {...props}
          />
        ))}
        {/* mockup v3: «Agregar bando» es una tarjeta más, anclada al final de los bandos */}
        <button
          type="button"
          disabled={!canAddSide(state)}
          title={canAddSide(state) ? undefined : t.tooMany(MAX_SIDES)}
          onClick={props.onAddSide}
          className="border-wiki-glass-line-strong text-wiki-muted hover:border-wiki-accent hover:text-wiki-text flex min-h-40 flex-col items-center justify-center gap-2 rounded-[var(--wiki-radius-panel)] border border-dashed font-semibold disabled:opacity-40"
        >
          <PlusIcon size={22} aria-hidden />
          {t.addSide}
        </button>
      </div>

      {(props.warnings ?? []).length > 0 && (
        <ul role="status" className="text-wiki-muted flex flex-col gap-1 text-xs">
          {(props.warnings ?? []).map((warning) => (
            <li key={warning}>{warning}</li>
          ))}
        </ul>
      )}

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={problem !== null}
            onClick={() => props.onRun("single", combatants)}
            className={buttonClass}
          >
            {t.runSingle}
          </button>
          <button
            type="button"
            disabled={problem !== null}
            onClick={() => props.onRun("step", combatants)}
            className={buttonClass}
          >
            {t.runStep}
          </button>
        </div>
        {problem && (
          <p role="status" className="text-wiki-muted text-sm">
            {problem}
          </p>
        )}
      </div>
    </div>
  );
}

function SideColumn({
  side,
  canRemove,
  atLimit,
  roster,
  busy,
  error,
  onRemoveSide,
  onRenameSide,
  onAddFromRoster,
  onAddQuick,
  onRemoveCombatant,
  onEdit,
}: SetupViewProps & { side: SetupSide; canRemove: boolean; atLimit: boolean }) {
  const t = esCombat.setup;
  const labels = esCombat.log.statLabel;
  const [sheetId, setSheetId] = useState("");
  const [quantity, setQuantity] = useState(1);
  // El selector va agrupado por partida y «Modelos», en el orden en que llegan
  const groups = [...new Set(roster.map((entry) => entry.group))];

  return (
    <section className="border-wiki-border rounded-wiki flex flex-col gap-3 border p-3">
      <header className="flex items-center gap-2">
        <input
          aria-label={t.sideName}
          className={`${inputClass} min-w-0 flex-1 font-bold`}
          value={side.name}
          maxLength={40}
          onChange={(event) => onRenameSide(side.id, event.target.value)}
        />
        {canRemove && (
          <button
            type="button"
            aria-label={t.removeSide(side.name)}
            onClick={() => onRemoveSide(side.id)}
            className="text-wiki-muted hover:text-wiki-text rounded-wiki p-1"
          >
            <XIcon size={16} aria-hidden />
          </button>
        )}
      </header>

      {side.combatants.length === 0 ? (
        <p className="text-wiki-muted text-sm">{t.emptySide}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {side.combatants.map((c) => {
            const empty = STAT_KEYS.filter((key) => isStatEmpty(c.stats[key]));
            const zero = STAT_KEYS.filter((key) => isStatZero(c.stats[key]));
            return (
              <li key={c.id} className="border-wiki-border rounded-wiki border px-2 py-1 text-sm">
                <div className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate font-bold">{c.name}</span>
                  <button
                    type="button"
                    aria-label={t.edit(c.name)}
                    onClick={() => onEdit(c.id)}
                    className="text-wiki-muted hover:text-wiki-text rounded-wiki p-1"
                  >
                    <PencilSimpleIcon size={14} aria-hidden />
                  </button>
                  <button
                    type="button"
                    aria-label={t.remove(c.name)}
                    onClick={() => onRemoveCombatant(c.id)}
                    className="text-wiki-muted hover:text-wiki-text rounded-wiki p-1"
                  >
                    <TrashIcon size={14} aria-hidden />
                  </button>
                </div>
                <p className="text-wiki-muted text-xs">
                  {t.hp(c.hp, c.hpMax)} · {t.mana(c.mana, c.manaMax)}
                  {c.abilities.length > 0 && ` · ${t.abilitiesCount(c.abilities.length)}`}
                </p>
                {startsDown(c) && <p className="text-wiki-danger text-xs">{t.startsDown}</p>}
                {cannotHurt(c) && <p className="text-wiki-danger text-xs">{t.cannotHurt}</p>}
                {zero.length > 0 && (
                  <p className="text-wiki-muted text-xs">
                    {t.zeroStats(zero.map((key) => labels[key]).join(", "))}
                  </p>
                )}
                {empty.length > 0 && (
                  <p className="text-wiki-danger text-xs">
                    {empty.map((key) => t.noValueFor(labels[key])).join(" · ")}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <div className="flex flex-wrap items-end gap-2 text-sm">
        <label className="flex min-w-0 flex-1 flex-col gap-1">
          {t.rosterLabel}
          <select
            className={inputClass}
            value={sheetId}
            disabled={roster.length === 0}
            onChange={(event) => setSheetId(event.target.value)}
          >
            <option value="">{roster.length === 0 ? t.rosterEmpty : t.rosterPlaceholder}</option>
            {groups.map((group) => (
              <optgroup key={group} label={group}>
                {roster
                  .filter((entry) => entry.group === group)
                  .map((entry) => (
                    <option key={entry.sheetId} value={entry.sheetId}>
                      {entry.name}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </label>
        <label className="flex w-20 flex-col gap-1">
          {t.quantity}
          <input
            type="number"
            min={1}
            max={MAX_COMBATANTS}
            className={inputClass}
            value={quantity}
            onChange={(event) =>
              setQuantity(Math.max(1, Math.trunc(Number(event.target.value)) || 1))
            }
          />
        </label>
        <button
          type="button"
          disabled={sheetId === "" || busy || atLimit}
          onClick={() => onAddFromRoster(side.id, sheetId, quantity)}
          className={buttonClass}
        >
          {busy ? t.loading : t.addFromRoster}
        </button>
      </div>
      {error && (
        <p role="alert" className="text-wiki-danger text-xs">
          {error}
        </p>
      )}

      <QuickEnemyForm onAdd={(template) => onAddQuick(side.id, template)} />
    </section>
  );
}
