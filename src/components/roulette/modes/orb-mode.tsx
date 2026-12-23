import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { RANKS, rankIndex } from "@/lib/roulette";
import { esRoulette } from "@/i18n/roulette";
import { starPath, starScene, starSparks, type StarScene } from "./orb-star";
import { motionFactor, type ModeProps } from "./types";

const words = esRoulette;

const STEP_MS = 1000; // si no se toca, el orbe sube solo de color
const HOLD_MS = 750; // pausa en el color final antes de salir disparado

/** "star" = la escena de la estrella fugaz está en pantalla; "done" = ya se mostró el resultado. */
type Phase = "orb" | "star" | "done";

/**
 * Orbe: cada toque sube un color (F → E → D…) hasta el rango obtenido. Entonces sale disparado hacia arriba,
 * el cielo se oscurece y una estrella fugaz sale de la esquina inferior, sube en curva y viene hacia la pantalla hasta
 * llenarla: empieza blanca y en pleno vuelo toma el color del rango. Cuanto más alto el rango, más larga y más grande.
 * Un toque la salta.
 */
export function OrbMode({ outcome, onDraw, onRevealed }: ModeProps) {
  const target = outcome ? rankIndex(outcome.rank) : 0;
  const [step, setStep] = useState(0);
  const [phase, setPhase] = useState<Phase>("orb");
  const hasRevealed = useRef(false);
  const atTarget = outcome !== null && step >= target;
  const current = outcome ? RANKS[step] : undefined;
  const scene = outcome ? starScene(outcome.rank) : null;

  /** Termina la escena (por tiempo o por un toque) y avisa una sola vez. */
  const reveal = useCallback(() => {
    if (hasRevealed.current) return;
    hasRevealed.current = true;
    setPhase("done");
    onRevealed();
  }, [onRevealed]);

  // Avance automático y salida de la estrella: son temporizadores, no estado derivado.
  useEffect(() => {
    if (!outcome || phase !== "orb") return;
    const factor = motionFactor();
    const timer = setTimeout(
      () => (atTarget ? setPhase("star") : setStep((value) => value + 1)),
      (atTarget ? HOLD_MS : STEP_MS) * factor,
    );
    return () => clearTimeout(timer);
  }, [outcome, step, atTarget, phase]);

  useEffect(() => {
    if (phase !== "star" || !scene) return;
    const timer = setTimeout(reveal, scene.totalMs * motionFactor());
    return () => clearTimeout(timer);
  }, [phase, scene, reveal]);

  const onTap = () => {
    if (!outcome) onDraw();
    else if (!atTarget) setStep((value) => Math.min(value + 1, target));
  };

  const hasLaunched = phase !== "orb";

  return (
    <div
      className="relative flex flex-col items-center gap-6 py-6"
      {...(current ? { "data-rank": current } : {})}
    >
      {phase === "star" && scene
        ? createPortal(
            <ShootingStar scene={scene} rank={outcome?.rank} onSkip={reveal} />,
            document.body,
          )
        : null}
      <button
        type="button"
        onClick={onTap}
        disabled={hasLaunched}
        aria-label={outcome ? words.orb.charging : words.orb.idle}
        className="relative rounded-full"
      >
        <span
          key={step}
          className={`orb flex items-center justify-center ${outcome ? "" : "orb--idle"} ${hasLaunched ? "orb--launch" : outcome ? "orb--charging" : ""}`}
        >
          <span className="relative font-display text-6xl font-black text-(--rank-ink) opacity-70">
            {current ?? ""}
          </span>
        </span>
        <span className={`orb-ring ${hasLaunched ? "orb-ring--go" : ""}`} />
      </button>

      <ol className="flex items-center gap-2" aria-label={words.orb.ladder}>
        {RANKS.map((rank, index) => {
          const isLit = outcome !== null && index <= step;
          return (
            <li
              key={rank}
              data-rank={rank}
              className={`h-2.5 w-6 rounded-full transition-colors ${isLit ? "rank-fill" : "bg-wiki-border"}`}
            />
          );
        })}
      </ol>
      <p className="text-sm text-wiki-muted" aria-live="polite">
        {outcome ? (hasLaunched ? " " : words.orb.charging) : words.orb.idle}
      </p>
    </div>
  );
}

/**
 * La escena del deseo, a pantalla completa: cielo nocturno, la estrella que sube en curva desde la esquina con su estela
 * y sus chispas, se acerca hasta llenar la pantalla, y el destello final. Va en <body> para tapar todo; los tiempos llegan como variables a roulette.css.
 * Tocarla la salta.
 */
function ShootingStar({
  scene,
  rank,
  onSkip,
}: {
  scene: StarScene;
  rank: string | undefined;
  onSkip: () => void;
}) {
  // La curva depende del tamaño de la pantalla; se calcula una vez, al empezar la escena.
  const [path] = useState(() => starPath(window.innerWidth, window.innerHeight, scene.sizePx));
  const style = {
    "--orbit-x": `${path.centerX}px`,
    "--orbit-y": `${path.centerY}px`,
    "--orbit-r": `${path.radius}px`,
    "--orbit-from": `${path.fromDeg}deg`,
    "--orbit-to": `${path.toDeg}deg`,
    "--near-scale": `${path.nearScale}`,
    "--wish-total": `${scene.totalMs}ms`,
    "--wish-flight": `${scene.flightMs}ms`,
    "--star-size": `${scene.sizePx}px`,
  } as CSSProperties;

  return (
    <button
      type="button"
      data-rank={rank}
      className="roulette wish"
      style={style}
      onClick={onSkip}
      aria-label={words.orb.skip}
    >
      <span className="wish-sky" />
      <span className="wish-stars" />
      {starSparks(scene, path).map((spark) => (
        <span
          key={spark.angleDeg}
          className={`wish-spark ${spark.colored ? "wish-spark--rank" : ""}`}
          style={
            {
              "--spark-angle": `${spark.angleDeg}deg`,
              "--spark-delay": `${spark.delayMs}ms`,
              "--spark-jitter": `${spark.jitterPx}px`,
            } as CSSProperties
          }
        />
      ))}
      <span className="wish-orbit">
        <span className="wish-tail-glow wish-white">
          <span className="wish-tail" />
        </span>
        <span className="wish-tail-glow wish-rank">
          <span className="wish-tail" />
        </span>
        <span className="wish-head wish-white" />
        <span className="wish-head wish-rank" />
      </span>
      <span className="wish-flash" />
    </button>
  );
}
