"use client";

import { useState } from "react";
import { DiceFiveIcon } from "@/components/icons/dice-five";
import { esDungeons } from "@/i18n/dungeons";
import { canRollTrap, DEFAULT_CHECK_DICE } from "@/lib/dungeons/trap";
import type { Pin } from "@/lib/dungeons/types";
import { rollDice } from "@/server/actions/dice";

const t = esDungeons.play.trap;

/** Las trampas de la sala que tienen algo para tirar. Las tiradas son secretas: las ve solo el GM. */
export function TrapRolls({ worldSlug, pins }: { worldSlug: string; pins: readonly Pin[] }) {
  const traps = pins.filter(canRollTrap);
  if (traps.length === 0) return null;
  return (
    <section data-trap-rolls="" className="flex flex-col gap-3 text-sm">
      <h3 className="text-wiki-muted text-xs font-bold tracking-wide uppercase">{t.title}</h3>
      {traps.map((pin) => (
        <TrapRoll key={pin.id} worldSlug={worldSlug} pin={pin} />
      ))}
      <p className="text-wiki-muted text-xs">{t.secret}</p>
    </section>
  );
}

function TrapRoll({ worldSlug, pin }: { worldSlug: string; pin: Pin }) {
  const { target, damageDice } = pin.trap;
  const checkDice = pin.trap.checkDice || DEFAULT_CHECK_DICE;
  const name = pin.label || esDungeons.pinKinds.trap;
  const [bonus, setBonus] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const roll = async (
    formula: string,
    label: string,
    value: number,
    say: (total: number) => string,
  ) => {
    setBusy(true);
    setError(null);
    const read = await rollDice({
      worldSlug,
      formula,
      label: label.slice(0, 100),
      modifiers: value === 0 ? [] : [{ op: "+", value }],
      visibility: "gm",
    }).catch(() => null);
    setBusy(false);
    const total = read?.ok ? read.rolls[0]?.total : undefined;
    if (total === undefined) {
      setError(read && !read.ok ? read.error : esDungeons.errors.failed);
      return;
    }
    setResult(say(total));
  };

  const rollCheck = (goal: number) => {
    const value = Number(bonus.trim() || "0");
    if (!Number.isInteger(value) || Math.abs(value) > 1000) return setError(t.badBonus);
    void roll(checkDice, t.checkLabel(name), value, (total) =>
      total >= goal ? t.passed(total, goal) : t.failed(total, goal),
    );
  };

  return (
    <div data-trap={pin.id} className="flex flex-col gap-2">
      <p className="font-bold break-words">{name}</p>
      {target !== null && (
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1">
            <span className="text-wiki-muted text-xs">{t.bonus}</span>
            <input
              data-trap-bonus=""
              value={bonus}
              inputMode="numeric"
              placeholder="0"
              onChange={(event) => setBonus(event.target.value)}
              className="border-wiki-border bg-wiki-bg rounded-wiki min-h-11 w-20 border px-2"
            />
          </label>
          <button
            type="button"
            data-trap-check=""
            disabled={busy}
            onClick={() => rollCheck(target)}
            className="btn min-h-11"
          >
            <DiceFiveIcon size={16} aria-hidden /> {t.check(checkDice, target)}
          </button>
        </div>
      )}
      {damageDice && (
        <button
          type="button"
          data-trap-damage=""
          disabled={busy}
          onClick={() => void roll(damageDice, t.damageLabel(name), 0, t.damaged)}
          className="btn min-h-11 self-start"
        >
          <DiceFiveIcon size={16} aria-hidden /> {t.damage(damageDice)}
        </button>
      )}
      <p data-trap-result="" role="status" className="font-bold empty:hidden">
        {result}
      </p>
      <p role="alert" className="text-wiki-danger empty:hidden">
        {error}
      </p>
    </div>
  );
}
