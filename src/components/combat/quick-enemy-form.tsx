"use client";

import { useState } from "react";
import { LightningIcon } from "@/components/icons/lightning";
import type { StatKey } from "@/engines/combat/types";
import { esCombat } from "@/i18n/combat";
import {
  type CombatantTemplate,
  formulaError,
  isStatEmpty,
  STAT_KEYS,
  usableAttacks,
} from "./setup-state";

const inputClass = "border-wiki-border bg-wiki-bg rounded-wiki w-full border px-2 py-1 text-sm";
const emptyStats: Record<StatKey, string> = {
  v: "",
  precision: "",
  f: "",
  dmg: "",
  dmgD: "",
  dmgM: "",
};

/** Un número entero de 0 o más escrito en un campo; null si no lo es. */
function parseWhole(text: string): number | null {
  const value = Number(text);
  return text.trim() !== "" && Number.isInteger(value) && value >= 0 ? value : null;
}

/** «Enemigo rápido»: un combatiente armado a mano (nombre, HP, maná y los 6 dados), sin ficha. */
export function QuickEnemyForm({ onAdd }: { onAdd: (template: CombatantTemplate) => void }) {
  const t = esCombat.setup.quick;
  const labels = esCombat.log.statLabel;
  const [name, setName] = useState("");
  const [hp, setHp] = useState("10");
  const [mana, setMana] = useState("0");
  const [stats, setStats] = useState(emptyStats);

  const hpValue = parseWhole(hp);
  const manaValue = parseWhole(mana);
  const errors = {
    name: name.trim() === "" ? t.nameRequired : null,
    hp: hpValue === null || hpValue < 1 ? t.hpInvalid : null,
    mana: manaValue === null ? t.manaInvalid : null,
  };
  const statErrors = STAT_KEYS.map((key) =>
    isStatEmpty(stats[key]) ? null : formulaError(stats[key]),
  );
  const invalid =
    errors.name !== null ||
    errors.hp !== null ||
    errors.mana !== null ||
    statErrors.some((error) => error !== null);

  const submit = () => {
    if (invalid || hpValue === null || manaValue === null) return;
    onAdd({
      name: name.trim(),
      stats,
      vars: {},
      hp: hpValue,
      hpMax: hpValue,
      mana: manaValue,
      manaMax: manaValue,
      attacks: usableAttacks(stats),
      abilities: [],
      personality: "balanced",
      farOrReady: false,
      canSurrender: true,
    });
    setName("");
    setStats(emptyStats);
  };

  return (
    // Plegado en un renglón: se abre al tocarlo y queda abierto para cargar varios seguidos
    <details aria-label={t.title} className="border-wiki-border rounded-wiki border text-sm">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-2 font-bold md:min-h-9 [&::-webkit-details-marker]:hidden">
        <LightningIcon size={16} aria-hidden />
        {t.title}
      </summary>
      <div className="flex flex-col gap-2 p-2 pt-0">
        <div className="grid grid-cols-2 gap-2">
          <label className="col-span-2 flex flex-col gap-1">
            {t.name}
            <input
              className={inputClass}
              value={name}
              maxLength={60}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1">
            {t.hp}
            <input
              className={inputClass}
              inputMode="numeric"
              value={hp}
              onChange={(event) => setHp(event.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1">
            {t.mana}
            <input
              className={inputClass}
              inputMode="numeric"
              value={mana}
              onChange={(event) => setMana(event.target.value)}
            />
          </label>
          {STAT_KEYS.map((key, index) => (
            <label key={key} className="flex flex-col gap-1">
              {labels[key]}
              <input
                className={inputClass}
                value={stats[key]}
                aria-invalid={statErrors[index] !== null}
                onChange={(event) => setStats({ ...stats, [key]: event.target.value })}
              />
              {statErrors[index] && (
                <span role="alert" className="text-wiki-danger text-xs">
                  {statErrors[index]}
                </span>
              )}
            </label>
          ))}
        </div>
        {(errors.hp ?? errors.mana) && (
          <p role="alert" className="text-wiki-danger text-xs">
            {errors.hp ?? errors.mana}
          </p>
        )}
        <button
          type="button"
          disabled={invalid}
          onClick={submit}
          className="border-wiki-border rounded-wiki min-h-11 self-start border px-3 py-1 md:min-h-0 hover:underline disabled:cursor-not-allowed disabled:opacity-50"
        >
          {t.add}
        </button>
      </div>
    </details>
  );
}
