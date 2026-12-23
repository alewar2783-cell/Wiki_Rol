import { useEffect, useState } from "react";
import type { Outcome, Rank } from "@/lib/roulette";
import { esRoulette } from "@/i18n/roulette";
import { motionFactor, type ModeProps } from "./types";

const words = esRoulette;

type Cell = { text: string; rank?: Rank };

const ITEM_H = 56;
const VISIBLE = 3;
const SPIN_ITEMS = 22; // casillas que pasan antes de frenar
const STOP_MS = [1700, 2600, 3500] as const; // cada rodillo frena más tarde que el anterior
const HOLD_MS = 800;

function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)] as T;
}

/** Tira de un rodillo: relleno al azar y, al final, la casilla ganadora entre dos vecinas. */
function strip(pool: readonly Cell[], final: Cell): Cell[] {
  return [...Array.from({ length: SPIN_ITEMS + 1 }, () => pick(pool)), final, pick(pool)];
}

/** Las tres tiras de la tirada. El relleno es solo decorado: sale de la bolsa del mismo rango. */
function buildReels(outcome: Outcome, eligibleRanks: readonly Rank[]): Cell[][] {
  const ranks = (eligibleRanks.length > 0 ? eligibleRanks : [outcome.rank]).map((rank) => ({
    text: rank,
    rank,
  }));
  const skills = [outcome.skill, ...outcome.rankPool];
  const types = [...new Set(skills.map((skill) => skill.actionType))].map((text) => ({ text }));
  const names = [...new Set(skills.map((skill) => skill.name))].map((text) => ({ text }));
  return [
    strip(ranks, { text: outcome.rank, rank: outcome.rank }),
    strip(types, { text: outcome.skill.actionType }),
    strip(names, { text: outcome.skill.name }),
  ];
}

function idleReels(eligibleRanks: readonly Rank[]): Cell[][] {
  const blank = [{ text: "" }, { text: "?" }, { text: "" }];
  const ranks = eligibleRanks.slice(0, VISIBLE).map((rank) => ({ text: rank, rank }));
  return [ranks.length === VISIBLE ? ranks : blank, blank, blank];
}

/** Tragaperras: tres rodillos que frenan en orden — rango, tipo de acción y habilidad. */
export function SlotsMode({ outcome, eligibleRanks, onDraw, onRevealed }: ModeProps) {
  const [reels] = useState(() =>
    outcome ? buildReels(outcome, eligibleRanks) : idleReels(eligibleRanks),
  );
  const [factor] = useState(motionFactor);
  const [isSpinning, setIsSpinning] = useState(false);
  const [stopped, setStopped] = useState(0);

  useEffect(() => {
    if (!outcome) return;
    // Un instante para que el navegador pinte la posición inicial antes de girar.
    const timers = [setTimeout(() => setIsSpinning(true), 40)];
    STOP_MS.forEach((ms, index) =>
      timers.push(setTimeout(() => setStopped(index + 1), 40 + ms * factor)),
    );
    timers.push(setTimeout(onRevealed, 40 + (STOP_MS[2] + HOLD_MS) * factor));
    return () => timers.forEach(clearTimeout);
  }, [outcome, factor, onRevealed]);

  const labels = [words.slots.rank, words.slots.type, words.slots.skill];
  let status: string = words.slots.idle;
  if (outcome) status = stopped === 0 ? words.slots.spinning : words.slots.landed(outcome.rank);

  return (
    <div className="flex w-full flex-col items-center gap-4 py-5">
      <div
        className="grid w-full max-w-[440px] grid-cols-[64px_minmax(0,1fr)_minmax(0,1.3fr)] gap-2 rounded-xl border border-wiki-border bg-wiki-panel p-2.5"
        {...(outcome && stopped > 0 ? { "data-rank": outcome.rank } : {})}
      >
        {reels.map((cells, reelIndex) => {
          const hasStopped = stopped > reelIndex;
          const offset = isSpinning ? (cells.length - VISIBLE) * ITEM_H : 0;
          return (
            <div key={reelIndex} className="flex min-w-0 flex-col gap-1">
              <span className="text-center text-[10px] font-semibold tracking-wider text-wiki-muted uppercase">
                {labels[reelIndex]}
              </span>
              <div className="slot-window" style={{ height: ITEM_H * VISIBLE }}>
                <div
                  className={`slot-strip ${isSpinning && !hasStopped ? "slot-strip--blur" : ""}`}
                  style={{
                    transform: `translateY(-${offset}px)`,
                    transitionDuration: `${(STOP_MS[reelIndex] ?? STOP_MS[2]) * factor}ms`,
                  }}
                >
                  {cells.map((cell, index) => (
                    <div
                      key={index}
                      className="flex items-center justify-center px-1.5"
                      style={{ height: ITEM_H }}
                    >
                      {cell.rank ? (
                        <span
                          data-rank={cell.rank}
                          className="rank-fill flex h-10 w-10 items-center justify-center rounded-wiki font-display text-lg font-black"
                        >
                          {cell.text}
                        </span>
                      ) : (
                        <span className="line-clamp-2 text-center text-xs leading-tight font-medium text-balance">
                          {cell.text}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
                <div className="slot-shade" />
                <div
                  className={`slot-line ${hasStopped ? "slot-line--hit" : ""}`}
                  style={{ top: ITEM_H, height: ITEM_H }}
                />
              </div>
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={onDraw}
        disabled={outcome !== null}
        className="rounded-wiki border-2 border-wiki-accent min-h-11 px-6 py-2 font-display font-bold text-wiki-accent enabled:hover:bg-wiki-accent enabled:hover:text-wiki-bg disabled:opacity-40"
      >
        {words.slots.pull}
      </button>
      <p className="min-h-6 text-center text-sm text-balance text-wiki-muted" aria-live="polite">
        {status}
      </p>
    </div>
  );
}
