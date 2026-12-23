"use client";

import { useEffect, useRef, useState } from "react";
import type { Combatant } from "@/engines/combat/types";
import { esCombat } from "@/i18n/combat";
import { RUN_OPTIONS, runComparison, type Tally } from "@/lib/combat/compare";
import type { SavedFight } from "@/lib/combat/saved-fights";
import { CompareResults } from "./compare-results";
import { newSeed } from "./run-state";
import { buttonClass, fieldClass, panelClass } from "./sim-ui";

/** Una foto de una pelea armada, lista para correr. */
export type Variant = { source: string; combatants: Combatant[]; sideNames: string[] };

/** La variante, o el mensaje de por qué no se puede correr. */
export type VariantResult = Variant | string;

type CompareViewProps = {
  saved: SavedFight[];
  current: () => VariantResult;
  fromSaved: (fight: SavedFight) => VariantResult;
};

type Outcome = { tallies: [Tally, Tally]; sideNames: [string[], string[]]; seed: number };

/** El texto del campo de semilla como entero de 32 bits, o null. */
export function parseSeed(text: string): number | null {
  if (!/^\d{1,10}$/.test(text.trim())) return null;
  const seed = Number(text.trim());
  return seed <= 0xffffffff ? seed : null;
}

/** Correr muchas veces dos variantes, A y B, y comparar. No toca la base. */
export function CompareView({ saved, current, fromSaved }: CompareViewProps) {
  const t = esCombat.compare;
  const [variants, setVariants] = useState<[Variant | null, Variant | null]>([null, null]);
  const [runs, setRuns] = useState<number>(RUN_OPTIONS[0]);
  // La semilla se elige al primer «Comparar» (al renderizar tiene que dar igual en servidor y navegador)
  const [seedText, setSeedText] = useState("");
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const job = useRef<{ cancelled: boolean } | null>(null);

  // Al salir del simulador no queda ninguna corrida andando
  useEffect(
    () => () => {
      if (job.current) job.current.cancelled = true;
    },
    [],
  );

  const running = progress !== null;
  const [a, b] = variants;

  const pick = (index: 0 | 1, result: VariantResult) => {
    if (typeof result === "string") return setMessage(result);
    setMessage(null);
    setOutcome(null);
    setVariants((now) => (index === 0 ? [result, now[1]] : [now[0], result]));
  };

  const run = async () => {
    if (!a || !b) return;
    const seed = seedText.trim() === "" ? newSeed() : parseSeed(seedText);
    if (seed === null) return setMessage(t.seedInvalid);
    setSeedText(String(seed));
    setMessage(null);
    setOutcome(null);
    setProgress({ done: 0, total: runs });
    const token = { cancelled: false };
    job.current = token;
    try {
      const tallies = await runComparison({
        variants: [a.combatants, b.combatants],
        seed,
        total: runs,
        isCancelled: () => token.cancelled,
        onProgress: (done, total) => setProgress({ done, total }),
      });
      if (tallies) setOutcome({ tallies, sideNames: [a.sideNames, b.sideNames], seed });
      else setMessage(t.cancelled);
    } catch {
      setMessage(t.failed);
    } finally {
      setProgress(null);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <p className="text-wiki-muted text-sm">{t.intro}</p>

      <div className="pane-md:grid-cols-2 grid grid-cols-1 gap-3">
        {([0, 1] as const).map((index) => {
          const letter = index === 0 ? "A" : "B";
          const variant = variants[index];
          return (
            <section key={letter} className={panelClass}>
              <h3 className="font-semibold">{t.variant(letter)}</h3>
              {variant ? (
                <div className="text-sm">
                  <p>{variant.source}</p>
                  <ul className="text-wiki-muted text-xs">
                    {variant.sideNames.map((side, i) => (
                      <li key={i}>
                        {side}:{" "}
                        {variant.combatants
                          .filter((c) => c.side === i)
                          .map((c) => c.name)
                          .join(", ")}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="text-wiki-muted text-sm">{t.empty}</p>
              )}
              <button
                type="button"
                className={buttonClass}
                disabled={running}
                onClick={() => pick(index, current())}
              >
                {t.useCurrent(letter)}
              </button>
              {saved.length > 0 && (
                <select
                  aria-label={t.fromSaved(letter)}
                  className={fieldClass}
                  value=""
                  disabled={running}
                  onChange={(event) => {
                    const fight = saved.find((f) => f.id === event.target.value);
                    if (fight) pick(index, fromSaved(fight));
                  }}
                >
                  <option value="">{t.fromSavedPlaceholder}</option>
                  {saved.map((fight) => (
                    <option key={fight.id} value={fight.id}>
                      {fight.name}
                    </option>
                  ))}
                </select>
              )}
            </section>
          );
        })}
      </div>

      <div className="flex flex-wrap items-end gap-3 text-sm">
        <label className="flex flex-col gap-1">
          {t.runs}
          <select
            className={fieldClass}
            value={runs}
            disabled={running}
            onChange={(event) => setRuns(Number(event.target.value))}
          >
            {RUN_OPTIONS.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          {t.seed}
          <input
            inputMode="numeric"
            className={`${fieldClass} w-36`}
            value={seedText}
            maxLength={10}
            disabled={running}
            onChange={(event) => setSeedText(event.target.value)}
          />
        </label>
        <button type="button" className={buttonClass} disabled={!a || !b || running} onClick={run}>
          {t.run}
        </button>
        {running && (
          <button
            type="button"
            className={buttonClass}
            onClick={() => {
              if (job.current) job.current.cancelled = true;
            }}
          >
            {t.cancel}
          </button>
        )}
      </div>
      <p className="text-wiki-muted text-xs">{t.seedHint}</p>

      {progress && (
        <div className="flex flex-col gap-1 text-sm">
          <p role="status">{t.progress(progress.done, progress.total)}</p>
          <progress
            aria-hidden
            className="accent-wiki-accent w-full"
            value={progress.done}
            max={progress.total}
          />
        </div>
      )}
      {message && (
        <p role="alert" className="text-wiki-danger text-sm">
          {message}
        </p>
      )}
      {outcome && <CompareResults {...outcome} />}
    </div>
  );
}
