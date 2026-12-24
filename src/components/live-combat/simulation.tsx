"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { newSeed } from "@/components/combat/run-state";
import { LogView } from "@/components/combat/log-view";
import { inputClass } from "@/components/bestiary/ui";
import { ArrowCounterClockwiseIcon } from "@/components/icons/arrow-counter-clockwise";
import { CheckIcon } from "@/components/icons/check";
import { XIcon } from "@/components/icons/x";
import { IconButton } from "@/components/shell/ui";
import { esLiveCombat } from "@/i18n/live-combat";
import { get, nameOf } from "@/lib/live-combat/fight";
import {
  type Outcome,
  outcomeOf,
  type OutcomeRow,
  simulate,
  simulationText,
} from "@/lib/live-combat/simulate";
import type { Fight, Fighter } from "@/lib/live-combat/types";
import { Avatar, NumberBox, SectionTitle } from "./parts";

const { sim: t, words } = esLiveCombat;

/** Cómo queda alguien con la vida que se ve en pantalla (el GM la pudo corregir). */
function wordFor(row: OutcomeRow): string | null {
  if (row.status === "fled") return words.fled;
  if (row.status === "yielded") return words.yielded;
  return row.hp <= 0 ? words.out : null;
}

/** Lo que le pasa a cada uno, con la vida para corregir. `onlyChanged`: calla a los que quedan igual. */
export function OutcomeRows({
  fight,
  rows,
  onlyChanged = false,
  onHp,
}: {
  fight: Fight;
  rows: OutcomeRow[];
  onlyChanged?: boolean;
  onHp: (id: string, hp: number) => void;
}) {
  const touched = rows.filter(
    (row) =>
      row.hp !== row.hpFrom ||
      row.manaSpent > 0 ||
      row.effects.length > 0 ||
      row.status !== get(fight, row.id)?.status,
  );
  const shown = onlyChanged ? touched : rows;
  if (shown.length === 0) return <p className="text-wiki-muted text-sm">{t.nothing}</p>;
  return (
    <ul className="divide-wiki-line divide-y">
      {shown.map((row) => {
        const c = get(fight, row.id);
        if (!c) return null;
        const extras = [
          wordFor(row),
          row.manaSpent > 0 ? t.mana(row.manaSpent) : null,
          ...row.effects.map((one) => one.name),
        ].filter((one) => one !== null);
        return (
          <li key={row.id} className="flex items-center gap-2.5 py-2">
            <Avatar of={c} size="sm" />
            <span className="min-w-0 flex-1">
              <b className="block text-sm leading-tight wrap-anywhere">{nameOf(fight, c)}</b>
              {extras.length > 0 && (
                <small className="text-wiki-muted block text-[13px]">{extras.join(" · ")}</small>
              )}
            </span>
            <span className="flex shrink-0 items-center gap-1.5 text-sm tabular-nums">
              <span className="text-wiki-muted">{t.from(row.hpFrom)}</span>
              <NumberBox
                value={row.hp}
                label={t.hpOf(nameOf(fight, c))}
                onCommit={(hp) => onHp(row.id, Math.min(hp, c.hpMax))}
                className={`${inputClass} w-20! text-center font-bold`}
              />
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Le pone a un resultado la vida que corrigió el GM. */
export const withHp = (outcome: Outcome, hp: Record<string, number>): Outcome => ({
  ...outcome,
  rows: outcome.rows.map((row) => {
    const value = hp[row.id];
    if (value === undefined) return row;
    const status: Fighter["status"] = value <= 0 ? "out" : row.status === "out" ? "in" : row.status;
    return { ...row, hp: value, status };
  }),
});

/**
 * Jugar sola la pelea, o lo que le falta. No cambia nada hasta «Aplicar»: se puede llevar el final, o cortar al empezar
 * una ronda y seguir a mano desde ahí.
 */
export function SimulationDialog({
  fight: now,
  onApply,
  onClose,
}: {
  fight: Fight;
  /** Devuelve si pudo. */
  onApply: (outcome: Outcome) => Promise<boolean>;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  // Se simula sobre cómo estaba al abrir: si mientras tanto cambia algo, las diferencias se suman igual
  const [fight] = useState(() => structuredClone(now));
  const [seed, setSeed] = useState(newSeed);
  const [round, setRound] = useState<number | null>(null);
  const [hp, setHp] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const node = dialog.current;
    if (!node?.open) node?.showModal();
    return () => node?.close();
  }, []);

  const sim = useMemo(() => simulate(fight, seed), [fight, seed]);
  const text = useMemo(
    () => (typeof sim === "string" ? null : simulationText(fight, sim)),
    [fight, sim],
  );
  const outcome = useMemo(
    () => (typeof sim === "string" ? null : withHp(outcomeOf(fight, sim, round), hp)),
    [fight, sim, round, hp],
  );
  const choose = (next: number | null) => {
    setRound(next);
    setHp({});
  };
  const cuts = typeof sim === "string" ? [] : [...sim.cuts.keys()];
  const lines = text?.lines.filter((line) => round === null || line.round < round) ?? [];

  const apply = async () => {
    if (!outcome) return;
    setBusy(true);
    const done = await onApply(outcome);
    setBusy(false);
    if (done) onClose();
  };

  return createPortal(
    <dialog
      ref={dialog}
      aria-label={t.title}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      className="wiki-float touch-form bg-wiki-canvas text-wiki-text m-auto max-h-[calc(100dvh-1rem)] w-[min(44rem,calc(100vw-1rem))] max-w-none p-0 backdrop:bg-black/60"
    >
      <div className="flex max-h-[calc(100dvh-1rem)] flex-col">
        <div className="border-wiki-line flex shrink-0 items-center gap-3 border-b py-1.5 pr-1.5 pl-4">
          <h2 className="min-w-0 flex-1 text-lg font-bold">{t.title}</h2>
          <IconButton icon={XIcon} label={esLiveCombat.desk.close} onClick={onClose} />
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
          {typeof sim === "string" || !text || !outcome ? (
            <p role="alert">{typeof sim === "string" ? sim : t.nothing}</p>
          ) : (
            <>
              <div>
                <p role="status" className="text-xl font-bold">
                  {text.headline}
                </p>
                <p className="text-wiki-muted text-sm">{t.untouched}</p>
              </div>
              <fieldset className="flex flex-wrap gap-2">
                <legend className="text-wiki-muted mb-1.5 text-[13px] font-bold">{t.take}</legend>
                <button
                  type="button"
                  aria-pressed={round === null}
                  onClick={() => choose(null)}
                  className={`btn ${round === null ? "border-(--wiki-focus) font-bold" : ""}`}
                >
                  {t.end}
                </button>
                {cuts.length > 0 && (
                  <select
                    aria-label={t.cutLabel}
                    value={round ?? ""}
                    onChange={(event) =>
                      choose(event.target.value === "" ? null : Number(event.target.value))
                    }
                    className={`${inputClass} w-auto! ${round === null ? "" : "border-(--wiki-focus)! font-bold"}`}
                  >
                    <option value="">{t.cutNone}</option>
                    {cuts.map((one) => (
                      <option key={one} value={one}>
                        {t.cut(one)}
                      </option>
                    ))}
                  </select>
                )}
              </fieldset>
              <section>
                <SectionTitle>{round === null ? t.howEnds : t.howIs(round)}</SectionTitle>
                <OutcomeRows
                  fight={fight}
                  rows={outcome.rows}
                  onHp={(id, value) => setHp((current) => ({ ...current, [id]: value }))}
                />
              </section>
              <details>
                <summary className="text-wiki-link flex min-h-9 cursor-pointer items-center text-sm">
                  {t.log}
                </summary>
                <LogView lines={lines} names={text.names} />
              </details>
            </>
          )}
        </div>
        <div className="border-wiki-line flex shrink-0 flex-wrap justify-end gap-2 border-t p-3">
          <button
            type="button"
            disabled={busy || typeof sim === "string"}
            onClick={() => {
              setSeed(newSeed());
              choose(null);
            }}
            className="btn"
          >
            <ArrowCounterClockwiseIcon size={18} />
            {t.again}
          </button>
          <button
            type="button"
            disabled={busy || !outcome}
            onClick={() => void apply()}
            className="btn btn-primary font-bold"
          >
            <CheckIcon size={18} />
            {round === null ? t.apply : t.applyCut(round)}
          </button>
        </div>
      </div>
    </dialog>,
    document.body,
  );
}

/** Los renglones de lo que pasó en un turno. */
export const TurnLog = ({ lines }: { lines: { text: string; depth: number }[] }) => (
  <ul className="flex flex-col gap-1 text-sm">
    {lines.map((line, index) => (
      <li key={index} className={["", "ml-4", "ml-8"][line.depth]}>
        {line.text}
      </li>
    ))}
  </ul>
);
