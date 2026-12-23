import { useEffect, useState } from "react";
import { RANKS, rankIndex, type Outcome, type Rank } from "@/lib/roulette";
import { esRoulette } from "@/i18n/roulette";
import { motionFactor, type ModeProps } from "./types";

const words = esRoulette;

type Phase = "idle" | "outer" | "hop" | "inner" | "done";

const OUTER_MS = 3400;
const HOP_MS = 1100;
const INNER_MS = 3800;
const PAUSE_MS = 500;
const TURNS = 4;
const RANK_ARC = 360 / RANKS.length;
const MAX_NAMES = 12;
const MIN_NAMES = 6;
const NAME_LIMIT = 15;

// Radios (el dibujo está centrado en 0,0).
const OUTER_R1 = 194;
const OUTER_R0 = 152;
const INNER_R1 = 148;
const INNER_R0 = 54;

/** Punto a `radius` del centro, con el ángulo medido en grados desde arriba y en sentido horario. */
function polar(radius: number, degrees: number): string {
  const radians = ((degrees - 90) * Math.PI) / 180;
  return `${(radius * Math.cos(radians)).toFixed(2)} ${(radius * Math.sin(radians)).toFixed(2)}`;
}

/** Sector de anillo entre dos radios y dos ángulos. */
function sector(r0: number, r1: number, from: number, to: number): string {
  const large = to - from > 180 ? 1 : 0;
  return `M ${polar(r1, from)} A ${r1} ${r1} 0 ${large} 1 ${polar(r1, to)} L ${polar(r0, to)} A ${r0} ${r0} 0 ${large} 0 ${polar(r0, from)} Z`;
}

function shuffled<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j] as T, copy[i] as T];
  }
  return copy;
}

/** Desvío dentro del sector para que no caiga siempre en el centro exacto. */
function jitter(arc: number): number {
  return (Math.random() - 0.5) * arc * 0.7;
}

/** Nombres del anillo interior: la ganadora más otras disponibles de su rango, barajadas. Solo es decorado. */
function buildNames(outcome: Outcome): { names: string[]; winnerIndex: number } {
  const others = shuffled(outcome.rankPool.filter((skill) => skill.id !== outcome.skill.id)).slice(
    0,
    MAX_NAMES - 1,
  );
  let names = shuffled([outcome.skill, ...others]).map((skill) => skill.name);
  while (names.length < MIN_NAMES) names = [...names, ...names];
  return { names, winnerIndex: names.indexOf(outcome.skill.name) };
}

function fillOf(rank: Rank): string {
  return rank === "A" || rank === "SS" ? `url(#wheel-grad-${rank})` : "var(--rank)";
}

function clip(name: string): string {
  return name.length > NAME_LIMIT ? `${name.slice(0, NAME_LIMIT - 1)}…` : name;
}

/** Ruleta anidada: el anillo exterior cae en el rango; después el interior cae en la habilidad. */
export function WheelMode({ outcome, eligibleRanks, onDraw, onRevealed }: ModeProps) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [outerDeg, setOuterDeg] = useState(0);
  const [innerDeg, setInnerDeg] = useState(0);
  const [inner] = useState(() => (outcome ? buildNames(outcome) : null));
  const [factor] = useState(motionFactor);

  // Secuencia de la animación: girar exterior → (salto si hubo fallback) → girar interior → revelar.
  useEffect(() => {
    if (!outcome || !inner) return;
    const hadFallback = outcome.rolledRank !== outcome.rank;
    const landOn = (rank: Rank) =>
      -(360 * TURNS + (rankIndex(rank) + 0.5) * RANK_ARC + jitter(RANK_ARC));
    const innerArc = 360 / inner.names.length;
    const timers: ReturnType<typeof setTimeout>[] = [];
    let at = 40; // un instante para que el navegador pinte la posición inicial antes de girar
    const schedule = (run: () => void, wait: number) => {
      timers.push(setTimeout(run, at));
      at += wait;
    };

    schedule(
      () => {
        setPhase("outer");
        setOuterDeg(landOn(outcome.rolledRank));
      },
      (OUTER_MS + PAUSE_MS) * factor,
    );
    if (hadFallback) {
      schedule(
        () => {
          setPhase("hop");
          setOuterDeg(landOn(outcome.rank));
        },
        (HOP_MS + PAUSE_MS * 2) * factor,
      );
    }
    schedule(
      () => {
        setPhase("inner");
        setInnerDeg(-(360 * (TURNS + 1) + (inner.winnerIndex + 0.5) * innerArc + jitter(innerArc)));
      },
      (INNER_MS + PAUSE_MS) * factor,
    );
    schedule(() => setPhase("done"), PAUSE_MS * 2 * factor);
    schedule(onRevealed, 0);

    return () => timers.forEach(clearTimeout);
  }, [outcome, inner, factor, onRevealed]);

  const showNames = inner !== null && (phase === "inner" || phase === "done");
  const names = showNames ? inner.names : Array.from({ length: MAX_NAMES }, () => "");
  const nameArc = 360 / names.length;
  const landedRank: Rank | null =
    !outcome || phase === "idle" || phase === "outer"
      ? null
      : phase === "hop"
        ? outcome.rolledRank
        : outcome.rank;
  // Mientras gira el exterior no se sabe el rango; cuando cae, el interior toma su color.
  const settledRank = showNames && outcome ? outcome.rank : null;

  let status: string = words.wheel.idle;
  if (outcome) {
    if (phase === "hop") status = words.wheel.fallback(outcome.rolledRank, outcome.rank);
    else if (settledRank) status = words.wheel.rank(settledRank);
    else status = words.wheel.spinning;
  }

  return (
    <div className="flex flex-col items-center gap-3 py-2">
      <div
        className="relative aspect-square w-full max-w-[420px]"
        {...(landedRank ? { "data-rank": landedRank } : {})}
      >
        <svg viewBox="-205 -212 410 417" className="h-full w-full" role="img" aria-label={status}>
          <defs>
            <linearGradient id="wheel-grad-A" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#a78bfa" />
              <stop offset="0.5" stopColor="#ffffff" />
              <stop offset="1" stopColor="#fbbf24" />
            </linearGradient>
            <linearGradient id="wheel-grad-SS" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#f87171" />
              <stop offset="0.25" stopColor="#fbbf24" />
              <stop offset="0.5" stopColor="#4ade80" />
              <stop offset="0.75" stopColor="#38bdf8" />
              <stop offset="1" stopColor="#a78bfa" />
            </linearGradient>
          </defs>

          {/* Anillo exterior: rangos */}
          <g
            className="wheel-ring"
            style={{
              transform: `rotate(${outerDeg}deg)`,
              transition: `transform ${(phase === "hop" ? HOP_MS : OUTER_MS) * factor}ms cubic-bezier(0.12, 0.62, 0.1, 1)`,
            }}
          >
            {RANKS.map((rank, index) => {
              const from = index * RANK_ARC;
              const isEligible = eligibleRanks.includes(rank);
              return (
                <g key={rank} data-rank={rank} opacity={isEligible ? 1 : 0.22}>
                  <path
                    d={sector(OUTER_R0, OUTER_R1, from, from + RANK_ARC)}
                    style={{ fill: fillOf(rank) }}
                    stroke="var(--wiki-bg)"
                    strokeWidth="2"
                  />
                  <text
                    transform={`rotate(${from + RANK_ARC / 2}) translate(0 ${-(OUTER_R0 + OUTER_R1) / 2})`}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize="24"
                    fontWeight="900"
                    fontFamily="var(--wiki-font-display)"
                    fill="var(--rank-ink)"
                  >
                    {rank}
                  </text>
                </g>
              );
            })}
          </g>

          {/* Anillo interior: habilidades del rango que salió */}
          <g
            className="wheel-ring"
            style={{
              transform: `rotate(${innerDeg}deg)`,
              transition: `transform ${INNER_MS * factor}ms cubic-bezier(0.12, 0.62, 0.1, 1)`,
            }}
          >
            {names.map((name, index) => {
              const from = index * nameArc;
              const isWinner = phase === "done" && inner !== null && index === inner.winnerIndex;
              return (
                <g key={index}>
                  <path
                    d={sector(INNER_R0, INNER_R1, from, from + nameArc)}
                    fill={
                      isWinner
                        ? "var(--rank)"
                        : index % 2 === 0
                          ? "var(--wiki-panel-bg)"
                          : "var(--wiki-panel-header-bg)"
                    }
                    stroke={settledRank ? "var(--rank)" : "var(--wiki-panel-border)"}
                    strokeWidth="1"
                  />
                  <text
                    transform={`rotate(${from + nameArc / 2 - 90})`}
                    x={INNER_R0 + 9}
                    dominantBaseline="central"
                    fontSize={names.length > 8 ? 10 : 11.5}
                    fontWeight={isWinner ? 700 : 500}
                    fill={
                      isWinner
                        ? "var(--rank-ink)"
                        : showNames
                          ? "var(--wiki-text)"
                          : "var(--wiki-text-muted)"
                    }
                  >
                    {clip(name)}
                  </text>
                </g>
              );
            })}
          </g>

          {/* Puntero fijo arriba */}
          <path
            className="wheel-pointer"
            d="M -13 -210 L 13 -210 L 0 -182 Z"
            fill="var(--wiki-accent)"
            stroke="var(--wiki-bg)"
            strokeWidth="2"
          />
        </svg>

        <button
          type="button"
          onClick={onDraw}
          disabled={outcome !== null}
          className={`absolute top-1/2 left-1/2 flex aspect-square w-[23%] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 font-display font-bold shadow-lg ${
            landedRank
              ? "rank-fill border-wiki-bg text-3xl font-black"
              : "border-wiki-accent bg-wiki-bg text-wiki-accent enabled:hover:bg-wiki-accent enabled:hover:text-wiki-bg"
          }`}
        >
          {landedRank ?? (outcome ? "…" : words.wheel.spin)}
        </button>
      </div>
      <p className="min-h-6 text-center text-sm text-balance text-wiki-muted" aria-live="polite">
        {status}
      </p>
    </div>
  );
}
