"use client";

import { useMemo, useState } from "react";
import { rolleandou } from "@/engines/combat/rolleandou/fight";
import { runFight } from "@/engines/combat/system";
import type { Combatant } from "@/engines/combat/types";
import { esCombat } from "@/i18n/combat";
import { fightSummary, logLines } from "@/lib/combat/log-text";
import { effectNumberText } from "@/lib/sheets/effects";
import { LogView } from "./log-view";
import { createStepper, initialStep, liveState } from "./run-state";
import type { RunMode } from "./setup-view";

const buttonClass =
  "border-wiki-border rounded-wiki border px-3 py-1 text-sm hover:underline disabled:cursor-not-allowed disabled:opacity-50";

type RunViewProps = {
  mode: RunMode;
  combatants: Combatant[];
  seed: number;
  /** Nombre de cada bando por su índice. */
  sideNames: Record<number, string>;
  onBack: () => void;
};

/** La corrida de una pelea: única (todo de una) o paso a paso. No toca la base. */
export function RunView(props: RunViewProps) {
  return props.mode === "single" ? <SingleRun {...props} /> : <StepRun {...props} />;
}

const namesOf = (combatants: Combatant[]): Record<string, string> =>
  Object.fromEntries(combatants.map((c) => [c.id, c.name]));

function Summary({ summary }: { summary: string[] }) {
  const [head, ...rest] = summary;
  return (
    <div className="flex flex-col gap-1">
      <p className="font-semibold">{head}</p>
      <ul className="text-sm">
        {rest.map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ul>
    </div>
  );
}

function SingleRun({ combatants, seed, sideNames, onBack }: RunViewProps) {
  const t = esCombat.run;
  const names = useMemo(() => namesOf(combatants), [combatants]);
  const result = useMemo(() => runFight(rolleandou, { combatants, seed }), [combatants, seed]);
  const lines = useMemo(() => logLines(result.events, names), [result, names]);
  const summary = useMemo(() => fightSummary(result, names, sideNames), [result, names, sideNames]);
  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-xl font-semibold">{t.resultTitle}</h2>
      <p className="text-wiki-muted text-sm">{t.seed(seed)}</p>
      <div>
        <button type="button" onClick={onBack} className={buttonClass}>
          {t.back}
        </button>
      </div>
      <Summary summary={summary} />
      <LogView lines={lines} names={names} />
    </div>
  );
}

/** Los botones del paso a paso: con la pelea terminada, «Siguiente» y «Hasta el final» se apagan. */
export function StepButtons({
  done,
  onNext,
  onToEnd,
  onBack,
}: {
  done: boolean;
  onNext: () => void;
  onToEnd: () => void;
  onBack: () => void;
}) {
  const t = esCombat.run;
  return (
    <div className="flex flex-wrap gap-2">
      <button type="button" disabled={done} onClick={onNext} className={buttonClass}>
        {t.next}
      </button>
      <button type="button" disabled={done} onClick={onToEnd} className={buttonClass}>
        {t.toEnd}
      </button>
      <button type="button" onClick={onBack} className={buttonClass}>
        {t.back}
      </button>
    </div>
  );
}

function StepRun({ combatants, seed, sideNames, onBack }: RunViewProps) {
  const t = esCombat.run;
  const names = useMemo(() => namesOf(combatants), [combatants]);
  // La pelea es un objeto con estado propio; solo se toca desde los clics, nunca al renderizar
  const [fight] = useState(() => rolleandou.createFight({ combatants, seed }));
  const [stepper] = useState(() => createStepper(fight));
  const [step, setStep] = useState(initialStep);
  const lines = useMemo(() => logLines(step.events, names), [step.events, names]);
  const live = useMemo(() => liveState(combatants, step.events), [combatants, step.events]);
  const summary = useMemo(
    () => (step.done ? fightSummary(fight.result(), names, sideNames) : null),
    [step.done, fight, names, sideNames],
  );
  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-xl font-semibold">{t.stepTitle}</h2>
      <p className="text-wiki-muted text-sm">{t.seed(seed)}</p>
      <p className="text-wiki-muted text-sm">{t.stepHint}</p>
      <StepButtons
        done={step.done}
        onNext={() => setStep(stepper.once())}
        onToEnd={() => setStep(stepper.toEnd())}
        onBack={onBack}
      />
      {summary ? <Summary summary={summary} /> : null}
      <section aria-label={t.statusTitle} className="flex flex-col gap-1">
        <h3 className="text-sm font-semibold">{t.statusTitle}</h3>
        <ul className="text-sm">
          {combatants.map((c) => {
            const status = live.status[c.id] ?? "active";
            const label = esCombat.log.summary.status[status];
            const side = sideNames[c.side] ?? esCombat.log.summary.sideFallback(c.side);
            return (
              <li key={c.id}>
                {c.name} ({side}):{" "}
                {t.hp(effectNumberText(live.hp[c.id] ?? c.hp), effectNumberText(c.hpMax))}
                {label ? ` (${label})` : ""}
              </li>
            );
          })}
        </ul>
      </section>
      <LogView lines={lines} names={names} />
    </div>
  );
}
