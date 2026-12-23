import { useEffect, useRef, useState } from "react";
import { RANKS, type Rank } from "@/lib/roulette";
import { esRoulette } from "@/i18n/roulette";
import { motionFactor, type ModeProps } from "./types";

const words = esRoulette;

type Point = { x: number; y: number };
type Segment = { from: Point; to: Point; ms: number; hop: number };

/** Casillas en espejo: F en el centro y los rangos altos hacia los dos bordes (SS … E F E … SS). */
const SLOTS: readonly Rank[] = [...RANKS.slice(1).reverse(), ...RANKS];

// Medidas del tablero (unidades del viewBox). Una columna por casilla.
const COL = 22;
const WIDTH = COL * SLOTS.length;
const ROWS = 16; // par, para que la esfera termine en el centro de una casilla
const ROW_H = 19;
const TOP = 40;
const PIN_R = 2.2;
const BALL_R = 6;
const HEIGHT = TOP + (ROWS - 1) * ROW_H + 30;
const START: Point = { x: WIDTH / 2, y: BALL_R + 3 };

const DROP_MS = 340;
const BOUNCE_MS = 170;
const HOP = 6;
const HOLD_MS = 900;

/**
 * Casilla donde cae un rango. Cada rango (menos F) tiene dos casillas, una por lado, y se elige al azar:
 * es solo decorado, las probabilidades las decide el motor.
 */
function slotFor(rank: Rank): number {
  const matches = SLOTS.flatMap((slotRank, index) => (slotRank === rank ? [index] : []));
  return matches[Math.floor(Math.random() * matches.length)] ?? 0;
}

function pinY(row: number): number {
  return TOP + row * ROW_H;
}

/**
 * Camino de la esfera hasta la casilla `slot`. En cada fila se desvía media columna a un lado;
 * los desvíos se reparten al azar, pero la cuenta total ya está fijada por el resultado.
 */
function buildPath(slot: number): Segment[] {
  let column = SLOTS.length / 2; // en columnas: el centro del tablero, sobre la casilla F
  let rightsLeft = slot + 1;
  const contacts: Point[] = [];
  for (let row = 0; row < ROWS; row++) {
    contacts.push({ x: column * COL, y: pinY(row) - PIN_R - BALL_R });
    const remaining = ROWS - row;
    const goRight =
      column <= 0 || rightsLeft === remaining
        ? true
        : column >= SLOTS.length || rightsLeft === 0
          ? false
          : Math.random() < rightsLeft / remaining;
    column += goRight ? 0.5 : -0.5;
    if (goRight) rightsLeft--;
  }
  const points = [START, ...contacts, { x: column * COL, y: HEIGHT - BALL_R - 2 }];
  const segments: Segment[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const isFall = i === 0 || i === points.length - 2;
    segments.push({
      from: points[i] as Point,
      to: points[i + 1] as Point,
      ms: isFall ? DROP_MS : BOUNCE_MS,
      hop: isFall ? 0 : HOP,
    });
  }
  return segments;
}

/** Posición dentro de un tramo: las caídas aceleran; los rebotes hacen un pequeño arco. */
function along(segment: Segment, t: number): Point {
  const { from, to, hop } = segment;
  if (hop === 0) return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t * t };
  return {
    x: from.x + (to.x - from.x) * t,
    y: from.y + (to.y - from.y) * t * t - hop * Math.sin(Math.PI * t),
  };
}

/** Plinko: la esfera cae rebotando entre pines hasta la casilla del rango obtenido. */
export function PlinkoMode({ outcome, eligibleRanks, onDraw, onRevealed }: ModeProps) {
  const ballRef = useRef<SVGCircleElement>(null);
  const [target] = useState(() => (outcome ? slotFor(outcome.rank) : null));
  const [path] = useState(() => (target === null ? null : buildPath(target)));
  const [factor] = useState(motionFactor);
  const [hasLanded, setHasLanded] = useState(false);

  // La caída se mueve cuadro a cuadro: es animación pura, no estado de React.
  useEffect(() => {
    const ball = ballRef.current;
    if (!path || !ball) return;
    const place = (point: Point) => {
      ball.setAttribute("cx", point.x.toFixed(1));
      ball.setAttribute("cy", point.y.toFixed(1));
    };
    const land = () => {
      const last = path[path.length - 1];
      if (last) place(last.to);
      setHasLanded(true);
    };
    let index = 0;
    let startedAt = performance.now();
    let frame = requestAnimationFrame(function tick(now: number) {
      let segment = path[index];
      while (segment && now - startedAt >= segment.ms * factor) {
        startedAt += segment.ms * factor;
        index++;
        segment = path[index];
      }
      if (!segment) {
        land();
        return;
      }
      place(along(segment, (now - startedAt) / (segment.ms * factor)));
      frame = requestAnimationFrame(tick);
    });
    // Con la pestaña en segundo plano el navegador no dibuja cuadros: el resultado llega igual.
    const total = path.reduce((sum, segment) => sum + segment.ms * factor, 0);
    const safety = setTimeout(() => {
      cancelAnimationFrame(frame);
      land();
    }, total + 500);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(safety);
    };
  }, [path, factor]);

  useEffect(() => {
    if (!hasLanded) return;
    const timer = setTimeout(onRevealed, HOLD_MS * factor);
    return () => clearTimeout(timer);
  }, [hasLanded, factor, onRevealed]);

  let status: string = words.plinko.idle;
  if (outcome) status = hasLanded ? words.plinko.rank(outcome.rank) : words.plinko.falling;

  return (
    <div className="flex w-full flex-col items-center gap-3 py-4">
      <div className="w-full max-w-[460px]">
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          className="block w-full"
          role="img"
          aria-label={status}
        >
          {Array.from({ length: ROWS }, (_, row) => {
            // Las filas pares llevan pines en los centros de columna; las impares, en las divisiones.
            const isEven = row % 2 === 0;
            const count = isEven ? SLOTS.length : SLOTS.length + 1;
            return Array.from({ length: count }, (_, pin) => (
              <circle
                key={`${row}-${pin}`}
                cx={(isEven ? pin + 0.5 : pin) * COL}
                cy={pinY(row)}
                r={PIN_R}
                fill="var(--wiki-text-muted)"
                opacity="0.7"
              />
            ));
          })}
          {SLOTS.slice(1).map((_, index) => (
            <line
              key={index}
              x1={(index + 1) * COL}
              x2={(index + 1) * COL}
              y1={pinY(ROWS - 1) + PIN_R}
              y2={HEIGHT}
              stroke="var(--wiki-panel-border)"
              strokeWidth="1.5"
            />
          ))}
          <circle
            ref={ballRef}
            className="plinko-ball"
            cx={START.x}
            cy={START.y}
            r={BALL_R}
            fill="var(--wiki-accent)"
            stroke="var(--wiki-bg)"
            strokeWidth="1.5"
          />
        </svg>
        <ol
          className="grid gap-px"
          style={{ gridTemplateColumns: `repeat(${SLOTS.length}, minmax(0, 1fr))` }}
        >
          {SLOTS.map((rank, index) => {
            const isHit = hasLanded && index === target;
            const isDim = hasLanded ? !isHit : !eligibleRanks.includes(rank);
            return (
              <li
                key={index}
                data-rank={rank}
                className={`rank-fill flex h-10 items-center justify-center font-display text-[10px] font-black sm:text-sm transition-all duration-300 first:rounded-bl-wiki last:rounded-br-wiki ${
                  isHit ? "plinko-slot--hit" : ""
                } ${isDim ? "opacity-25" : ""}`}
              >
                {rank}
              </li>
            );
          })}
        </ol>
      </div>

      <button
        type="button"
        onClick={onDraw}
        disabled={outcome !== null}
        className="rounded-wiki border-2 border-wiki-accent min-h-11 px-6 py-2 font-display font-bold text-wiki-accent enabled:hover:bg-wiki-accent enabled:hover:text-wiki-bg disabled:opacity-40"
      >
        {words.plinko.drop}
      </button>
      <p className="min-h-6 text-center text-sm text-balance text-wiki-muted" aria-live="polite">
        {status}
      </p>
    </div>
  );
}
