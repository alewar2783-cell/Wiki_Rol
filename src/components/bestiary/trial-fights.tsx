"use client";

import { useEffect, useRef, useState } from "react";
import { SwordIcon } from "@/components/icons/sword";
import { esBestiary } from "@/i18n/bestiary";
import {
  TRIAL_FIGHTS,
  TRIAL_MS,
  type TrialRequest,
  type TrialResult,
  trialResult,
} from "@/lib/bestiary/trial";
import type { Party } from "@/lib/bestiary/types";
import type { Combatant } from "@/engines/combat/types";
import type { Tally } from "@/lib/combat/compare";

const t = esBestiary.trial;

type State =
  | { step: "idle" }
  | { step: "running"; done: number }
  | { step: "done"; result: TrialResult }
  | { step: "failed" };

/**
 * «Probar 10 peleas»: corre peleas de verdad en otro hilo y dice cuántas gana el grupo. Quien la use le pone una `key`
 * que cambie con los combatientes: así un resultado viejo nunca queda al lado de otra criatura.
 */
export function TrialFights({
  combatants,
  party,
  onResult,
}: {
  combatants: Combatant[] | null;
  party: Party;
  onResult: (result: TrialResult) => void;
}) {
  const [state, setState] = useState<State>({ step: "idle" });
  const stop = useRef<(() => void) | null>(null);

  // Al irse de la pantalla (Next la deja montada) no queda nada corriendo
  useEffect(
    () => () => {
      if (!stop.current) return;
      stop.current();
      setState({ step: "idle" });
    },
    [],
  );

  if (!combatants) return <p className="text-wiki-muted text-[13px]">{t.unavailable}</p>;

  function run(fighters: Combatant[]) {
    let last: Tally | null = null;
    let worker: Worker;
    try {
      worker = new Worker(new URL("../../lib/bestiary/trial-worker.ts", import.meta.url), {
        type: "module",
      });
    } catch {
      setState({ step: "failed" });
      return;
    }
    const finish = () => {
      stop.current?.();
      if (!last || last.runs === 0) return setState({ step: "failed" });
      const result = trialResult(last, party);
      setState({ step: "done", result });
      onResult(result);
    };
    const timer = setTimeout(finish, TRIAL_MS);
    stop.current = () => {
      clearTimeout(timer);
      worker.terminate();
      stop.current = null;
    };
    worker.onmessage = ({ data }: MessageEvent<Tally>) => {
      last = data;
      if (data.runs >= TRIAL_FIGHTS) finish();
      else setState({ step: "running", done: data.runs });
    };
    worker.onerror = finish;
    const request: TrialRequest = {
      combatants: fighters,
      seed: Math.floor(Math.random() * 2 ** 32),
      total: TRIAL_FIGHTS,
    };
    worker.postMessage(request);
    setState({ step: "running", done: 0 });
  }

  const running = state.step === "running";
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-2">
        {/* El mismo botón prueba y cancela: el foco no se pierde */}
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => {
            if (!running) return run(combatants);
            stop.current?.();
            setState({ step: "idle" });
          }}
        >
          <SwordIcon size={16} />
          {running ? t.cancel : state.step === "idle" ? t.run(TRIAL_FIGHTS) : t.again}
        </button>
        {running && (
          <span className="text-wiki-muted text-[13px] tabular-nums">
            {t.progress(state.done, TRIAL_FIGHTS)}
          </span>
        )}
      </div>
      <p role="status" className="text-wiki-soft text-sm leading-snug empty:hidden">
        {state.step === "done"
          ? t.result(state.result.wins, state.result.runs, state.result.lostPct)
          : state.step === "failed"
            ? t.failed
            : ""}
      </p>
      {state.step === "done" && (
        <p className="text-wiki-muted text-[13px] leading-snug">{t.how(party.hp, party.dmg)}</p>
      )}
    </div>
  );
}
